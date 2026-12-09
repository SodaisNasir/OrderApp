<?php
/**
 * Upload to: /API/POS/stripe_create_payment_intent.php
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

$amount = isset($_POST['amount']) ? (int) $_POST['amount'] : 0; // in cents
$currency = strtolower($_POST['currency'] ?? 'eur');
$branchId = $_POST['branch_id'] ?? '';
$userId = $_POST['user_id'] ?? '';
$description = $_POST['description'] ?? 'POS Tap to Pay Order';

if ($amount <= 0) {
    http_response_code(400);
    echo json_encode(['status' => false, 'message' => 'Invalid amount']);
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
    $paymentIntent = \Stripe\PaymentIntent::create([
        'amount' => $amount,
        'currency' => $currency,
        'payment_method_types' => ['card_present'],
        'capture_method' => 'automatic',
        'description' => $description,
        'metadata' => [
            'branch_id' => (string) $branchId,
            'user_id' => (string) $userId,
            'platform' => 'pos_tap_to_pay',
        ],
    ]);

    echo json_encode([
        'status' => true,
        'payment_intent_id' => $paymentIntent->id,
        'client_secret' => $paymentIntent->client_secret,
        'payment_intent' => [
            'id' => $paymentIntent->id,
            'client_secret' => $paymentIntent->client_secret,
        ],
    ]);
} catch (\Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'status' => false,
        'message' => $e->getMessage(),
    ]);
}
