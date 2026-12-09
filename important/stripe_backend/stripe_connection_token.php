<?php
/**
 * Upload to: /API/POS/stripe_connection_token.php
 * Requires: composer require stripe/stripe-php
 */
header('Content-Type: application/json');

$expectedToken = 'as23rlkjadsnlkcj23qkjnfsDKJcnzdfb3353ads54vd3favaeveavgbqaerbVEWDSC';
$token = $_POST['token'] ?? '';
if ($token !== $expectedToken) {
    http_response_code(401);
    echo json_encode(['status' => false, 'message' => 'Unauthorized']);
    exit;
}

require_once __DIR__ . '/../../vendor/autoload.php';

$stripeSecret = !empty($_POST['stripe_secret'])
    ? trim($_POST['stripe_secret'])
    : getenv('STRIPE_SECRET_KEY');

if (empty($stripeSecret)) {
    http_response_code(400);
    echo json_encode(['status' => false, 'message' => 'Stripe secret key is missing']);
    exit;
}

\Stripe\Stripe::setApiKey($stripeSecret);

try {
    $connectionToken = \Stripe\Terminal\ConnectionToken::create();
    echo json_encode([
        'status' => true,
        'secret' => $connectionToken->secret,
    ]);
} catch (\Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'status' => false,
        'message' => $e->getMessage(),
    ]);
}
