<?php
declare(strict_types=1);
require dirname(__DIR__) . '/bootstrap.php';

const DEMO_EMAIL = 'coordinator@example.com';
// These credentials are public and grant access only to the classroom drive form.
const DEMO_PASSWORD = 'AmanatDemo26!';
const DEMO_PASSWORD_HASH = '$2y$10$gvmg5K.eqe4PMA8yYNdrHOIW.1Sa80xHE3HuCZGBe/Q.yFalXWyHS';

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
startRegistrySession();

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'HEAD', 'POST'], true)) {
    header('Allow: GET, HEAD, POST');
    http_response_code(405);
    exit;
}

$error = '';
if ($method === 'POST') {
    $token = $_POST['csrf'] ?? '';
    $action = $_POST['action'] ?? '';
    if (!is_string($token) || !hash_equals($_SESSION['csrf'], $token)) {
        http_response_code(403);
        $error = 'This form expired. Please try again.';
    } elseif ($action === 'sign-out') {
        if (!session_regenerate_id(true)) {
            throw new RuntimeException('Could not renew the session.');
        }
        unset($_SESSION['coordinator']);
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        header('Location: login.php', true, 303);
        exit;
    } elseif ($action === 'sign-in') {
        $email = $_POST['email'] ?? '';
        $password = $_POST['password'] ?? '';
        if (is_string($email) && is_string($password) && strlen($password) <= 72
            && strcasecmp(trim($email), DEMO_EMAIL) === 0 && password_verify($password, DEMO_PASSWORD_HASH)) {
            if (!session_regenerate_id(true)) {
                throw new RuntimeException('Could not renew the session.');
            }
            $_SESSION['coordinator'] = true;
            $_SESSION['csrf'] = bin2hex(random_bytes(32));
            header('Location: drives.html#coordinator-desk', true, 303);
            exit;
        }
        http_response_code(422);
        $error = 'The email or password did not match the demo credentials.';
    } else {
        http_response_code(400);
        $error = 'Choose a valid sign-in action.';
    }
}

$signedIn = ($_SESSION['coordinator'] ?? false) === true;
$csrf = htmlspecialchars($_SESSION['csrf'], ENT_QUOTES, 'UTF-8');
session_write_close();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Sign in to AMANAT's classroom coordinator desk to register a donation drive.">
  <title><?= $signedIn ? 'Coordinator session' : 'Coordinator sign-in' ?> | AMANAT</title>
  <link rel="icon" href="assets/images/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="css/styles.css">
  <link rel="stylesheet" href="css/header.css">
  <link rel="stylesheet" href="css/login.css">
</head>
<body class="login-page">
  <a class="skip-link" href="#main">Skip to sign-in</a>
  <header class="brand-header login-header">
    <a class="wordmark" href="index.html">Amanat</a>
    <a class="login-back" href="drives.html">Browse drives <span aria-hidden="true">↗</span></a>
  </header>
  <main id="main" class="login-main">
    <section class="login-panel" aria-labelledby="login-title">
      <p class="login-eyebrow">Coordinator desk</p>
      <h1 id="login-title"><?= $signedIn ? 'You’re signed in.' : 'Coordinator sign-in' ?></h1>
      <p class="login-intro"><?= $signedIn ? 'Your demo coordinator session is active in this browser.' : 'Sign in to publish a donation drive for Islamabad or Rawalpindi.' ?></p>
      <?php if ($error !== ''): ?>
        <p class="error-box" role="alert"><?= htmlspecialchars($error, ENT_QUOTES, 'UTF-8') ?></p>
      <?php endif; ?>
      <?php if ($signedIn): ?>
        <a class="button primary login-submit" href="drives.html#coordinator-desk">Open the coordinator desk <span aria-hidden="true">→</span></a>
        <form class="login-form" action="login.php" method="post">
          <input type="hidden" name="csrf" value="<?= $csrf ?>">
          <button class="button login-sign-out" type="submit" name="action" value="sign-out">Sign out</button>
        </form>
      <?php else: ?>
        <form class="login-form" action="login.php" method="post">
          <input type="hidden" name="csrf" value="<?= $csrf ?>">
          <label for="email">Email</label>
          <input id="email" name="email" type="email" autocomplete="username" placeholder="coordinator@example.com" maxlength="160" required>
          <label for="password">Password</label>
          <input id="password" name="password" type="password" autocomplete="current-password" placeholder="Enter demo password" maxlength="72" required>
          <button class="button primary login-submit" type="submit" name="action" value="sign-in">Sign in <span aria-hidden="true">→</span></button>
        </form>
        <aside class="login-demo" aria-labelledby="demo-credentials">
          <h2 id="demo-credentials">Demo credentials</h2>
          <dl>
            <dt>Email</dt><dd><code><?= DEMO_EMAIL ?></code></dd>
            <dt>Password</dt><dd><code><?= DEMO_PASSWORD ?></code></dd>
          </dl>
        </aside>
        <p class="login-guest">Here to donate? <a href="drives.html#pledge-desk">Make a pledge as a guest</a>.</p>
      <?php endif; ?>
    </section>
    <figure class="login-photo">
      <img src="assets/images/generated/rawalpindi-collection-1200.webp"
        srcset="assets/images/generated/rawalpindi-collection-640.webp 640w, assets/images/generated/rawalpindi-collection-1200.webp 1200w"
        sizes="(max-width: 760px) 100vw, 50vw" width="1200" height="800"
        alt="Volunteers arranging relief supplies at a neighbourhood collection point.">
      <figcaption>
        <span>Islamabad &amp; Rawalpindi</span>
        <strong>Community Donation<br>Drive Manager</strong>
      </figcaption>
    </figure>
  </main>
</body>
</html>
