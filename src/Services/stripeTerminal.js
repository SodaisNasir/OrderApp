import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { requestNeededAndroidPermissions } from '@stripe/stripe-terminal-react-native';

const POS_TOKEN = 'as23rlkjadsnlkcj23qkjnfsDKJcnzdfb3353ads54vd3favaeveavgbqaerbVEWDSC';
const DEFAULT_BASE_URL = 'https://foodola.foodola.shop';
const STRIPE_KEYS_STORAGE_KEY = '@pos_stripe_keys';

export const resolveStripeBaseUrl = async () => {
  let bUrl = DEFAULT_BASE_URL;
  try {
    const pdfBase = await AsyncStorage.getItem('PdfBaseUrl');
    if (pdfBase) {
      bUrl = pdfBase.replace(/\/+$/, '');
    } else {
      const storedBase = await AsyncStorage.getItem('baseUrl');
      if (storedBase) {
        bUrl = storedBase.replace(/\/Laravel\/api\/?$/i, '').replace(/\/+$/, '');
      }
    }
  } catch (e) {
    // Fallback to default base URL
  }
  return bUrl;
};

/**
 * Fetches Stripe keys (stripe_secret_key, stripe_client_key) from
 * `${baseUrl}/admin_panel/manage_keys.php` (same API used in Foodolas).
 */
export const fetchStripeKeysFromApi = async (baseUrlOverride = null) => {
  const bUrl = (baseUrlOverride || (await resolveStripeBaseUrl())).replace(/\/+$/, '');

  try {
    const response = await fetch(`${bUrl}/admin_panel/manage_keys.php`, {
      method: 'GET',
      headers: {
        token: POS_TOKEN,
        Accept: 'application/json',
      },
    });

    const text = await response.text();
    const data = JSON.parse(text);

    if (Array.isArray(data)) {
      const stripeSecretKey =
        data.find(item => item?.key_name === 'stripe_secret_key')?.key_value || '';
      const stripeClientKey =
        data.find(item => item?.key_name === 'stripe_client_key')?.key_value || '';

      if (stripeSecretKey || stripeClientKey) {
        await AsyncStorage.setItem(
          STRIPE_KEYS_STORAGE_KEY,
          JSON.stringify({ stripeSecretKey, stripeClientKey, baseUrl: bUrl }),
        );
      }

      return { stripeSecretKey, stripeClientKey };
    }
  } catch (e) {
    // Fall back to cached keys if network momentarily fails
  }

  try {
    const cached = await AsyncStorage.getItem(STRIPE_KEYS_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed?.baseUrl === bUrl) {
        return {
          stripeSecretKey: parsed.stripeSecretKey || '',
          stripeClientKey: parsed.stripeClientKey || '',
        };
      }
    }
  } catch (e) {
    // Ignore cache read error
  }

  return { stripeSecretKey: '', stripeClientKey: '' };
};

/**
 * Fetches a short-lived Stripe Terminal ConnectionToken secret.
 * Tries `${baseUrl}/API/POS/stripe_connection_token.php` first; if 404,
 * falls back to Stripe API using `stripe_secret_key` from `manage_keys.php`.
 */
export const fetchStripeConnectionToken = async () => {
  const bUrl = await resolveStripeBaseUrl();
  const { stripeSecretKey } = await fetchStripeKeysFromApi(bUrl);

  const formData = new FormData();
  formData.append('token', POS_TOKEN);
  if (stripeSecretKey) {
    formData.append('stripe_secret', stripeSecretKey);
  }

  const response = await fetch(`${bUrl}/API/POS/stripe_connection_token.php`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: formData,
  });

  if (response.status === 404 && stripeSecretKey) {
    const stripeRes = await fetch('https://api.stripe.com/v1/terminal/connection_tokens', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });
    const stripeData = await stripeRes.json();
    if (!stripeRes.ok || !stripeData?.secret) {
      throw new Error(
        stripeData?.error?.message || 'Failed to create Stripe Terminal connection token',
      );
    }
    return stripeData.secret;
  }

  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`Invalid Stripe connection token response (HTTP ${response.status})`);
  }

  if (!response.ok || !data?.secret) {
    throw new Error(data?.message || data?.error || 'Failed to fetch Stripe connection token');
  }

  return data.secret;
};

/**
 * Creates a card_present PaymentIntent.
 * Tries `${baseUrl}/API/POS/stripe_create_payment_intent.php` first; if 404,
 * falls back to Stripe API using `stripe_secret_key` from `manage_keys.php`.
 */
export const createStripePaymentIntent = async ({
  amountEur,
  branchId,
  userId,
  description,
}) => {
  const bUrl = await resolveStripeBaseUrl();
  const amountCents = Math.round((parseFloat(amountEur) || 0) * 100);
  if (amountCents <= 0) {
    throw new Error('Payment amount must be greater than 0.');
  }

  const { stripeSecretKey } = await fetchStripeKeysFromApi(bUrl);

  const formData = new FormData();
  formData.append('token', POS_TOKEN);
  formData.append('amount', String(amountCents));
  formData.append('currency', 'eur');
  if (stripeSecretKey) {
    formData.append('stripe_secret', stripeSecretKey);
  }
  if (userId) {
    formData.append('user_id', String(userId));
  }
  if (branchId) {
    formData.append('branch_id', String(branchId));
  }
  if (description) {
    formData.append('description', String(description));
  }

  const response = await fetch(`${bUrl}/API/POS/stripe_create_payment_intent.php`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: formData,
  });

  if (response.status === 404 && stripeSecretKey) {
    const bodyParams = new URLSearchParams();
    bodyParams.append('amount', String(amountCents));
    bodyParams.append('currency', 'eur');
    bodyParams.append('payment_method_types[]', 'card_present');
    bodyParams.append('capture_method', 'automatic');
    if (description) {
      bodyParams.append('description', String(description));
    }

    const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: bodyParams.toString(),
    });
    const stripeData = await stripeRes.json();
    if (!stripeRes.ok || !stripeData?.client_secret) {
      throw new Error(
        stripeData?.error?.message || 'Failed to create Stripe PaymentIntent',
      );
    }
    return {
      clientSecret: stripeData.client_secret,
      paymentIntentId: stripeData.id || '',
      locationId: '',
    };
  }

  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`Invalid PaymentIntent response (HTTP ${response.status})`);
  }

  const clientSecret =
    data?.client_secret ||
    data?.clientSecret ||
    data?.payment_intent?.client_secret;
  if (!response.ok || !clientSecret) {
    throw new Error(data?.message || data?.error || 'Failed to create Stripe PaymentIntent');
  }

  return {
    clientSecret,
    paymentIntentId:
      data?.payment_intent_id || data?.id || data?.payment_intent?.id || '',
    locationId: data?.location_id || data?.locationId || '',
  };
};

/**
 * Fetches an existing Stripe Terminal Location ID, or creates a default one if none exists.
 */
export const ensureStripeTerminalLocation = async () => {
  const bUrl = await resolveStripeBaseUrl();
  const { stripeSecretKey } = await fetchStripeKeysFromApi(bUrl);
  if (!stripeSecretKey) {
    throw new Error('Stripe secret key not found.');
  }

  const listRes = await fetch('https://api.stripe.com/v1/terminal/locations?limit=1', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${stripeSecretKey}`,
    },
  });
  const listData = await listRes.json();
  if (listRes.ok && Array.isArray(listData?.data) && listData.data.length > 0) {
    return listData.data[0].id;
  }

  const params = new URLSearchParams();
  params.append('display_name', 'OrderApp POS');
  params.append('address[line1]', 'Hauptstrasse 1');
  params.append('address[city]', 'Berlin');
  params.append('address[postal_code]', '10115');
  params.append('address[country]', 'DE');

  const createRes = await fetch('https://api.stripe.com/v1/terminal/locations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeSecretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });
  const createData = await createRes.json();
  if (!createRes.ok || !createData?.id) {
    throw new Error(
      createData?.error?.message || 'Failed to create Stripe Terminal Location.',
    );
  }
  return createData.id;
};

/**
 * Verifies the latest PaymentIntent status directly from Stripe API.
 * Used to recover if confirmPaymentIntent was interrupted (e.g. app backgrounded)
 * and left the SDK in an unknown state.
 */
export const verifyPaymentIntentStatus = async paymentIntentId => {
  if (!paymentIntentId) {
    return null;
  }
  try {
    const bUrl = await resolveStripeBaseUrl();
    const { stripeSecretKey } = await fetchStripeKeysFromApi(bUrl);
    if (!stripeSecretKey) {
      return null;
    }
    const res = await fetch(
      `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(paymentIntentId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
        },
      },
    );
    const data = await res.json();
    if (res.ok && data?.id) {
      return data.status || null;
    }
  } catch (e) {
    // Ignore verification network error
  }
  return null;
};

/**
 * Requests Android runtime permissions required by Stripe Terminal (Location).
 */
export const ensureTerminalPermissions = async () => {
  if (Platform.OS !== 'android') {
    return true;
  }
  const result = await requestNeededAndroidPermissions({
    accessFineLocation: {
      title: 'Location Permission',
      message: 'Stripe Terminal requires location access to process NFC Tap to Pay payments.',
      buttonPositive: 'Allow',
    },
  });
  return !result?.error;
};
