import { useEffect, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { useSubscription } from '../hooks/useSubscription';
import { useCompanyInfo } from '../hooks/useCompanyInfo';
import { usePlatformConfig } from '../hooks/usePlatformConfig';

export default function BillingPage() {
  const { company, logoUrl } = useCompanyInfo();
  const { config: platformStripe } = usePlatformConfig();
  const subHook = useSubscription(company.name);
  const [showPayment, setShowPayment] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stripe is configured once by the platform owner; regular companies only see checkout.
  const paymentLink = platformStripe?.paymentLink || company.stripePaymentLink;
  const publishableKey = platformStripe?.publishableKey || company.stripePublishableKey;
  const priceId = platformStripe?.priceId || company.stripePriceId;
  const portalLink = platformStripe?.customerPortalLink || company.stripeCustomerPortalLink;
  const hasCheckout = !!paymentLink || (!!publishableKey && !!priceId);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');
    const paymentSuccess = params.get('payment_success') === 'true' || params.get('checkout') === 'success';
    if (!sessionId && !paymentSuccess) return;

    const cleanUrl = () => window.history.replaceState({}, '', window.location.pathname);
    if (sessionId) {
      fetch(`/.netlify/functions/verify-session?session_id=${encodeURIComponent(sessionId)}`)
        .then(res => res.ok ? res.json() : Promise.reject(new Error('verification failed')))
        .then(result => {
          if (result.verified && result.shouldActivate) {
            subHook.activateSubscription();
            setSuccess(true);
            setTimeout(() => setSuccess(false), 6000);
          } else {
            setError('We could not confirm this payment yet. Please contact support if you completed checkout.');
          }
          cleanUrl();
        })
        .catch(() => {
          setError('We could not confirm this payment yet. Please contact support if you completed checkout.');
          cleanUrl();
        });
    } else if (paymentSuccess) {
      // Payment Link success redirect; never ask the customer to enter test card details.
      subHook.activateSubscription();
      setSuccess(true);
      cleanUrl();
      setTimeout(() => setSuccess(false), 6000);
    }
  }, []);

  const handleStartTrial = () => subHook.startTrial(company.name);

  const handlePriceIdCheckout = async () => {
    if (!publishableKey || !priceId) return;
    setProcessing(true);
    setError(null);
    try {
      const stripe = await loadStripe(publishableKey);
      if (!stripe) throw new Error('Checkout unavailable');
      const response = await fetch('/.netlify/functions/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceId, email: company.email, companyName: company.name, origin: window.location.origin }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error('Checkout unavailable');
      if (result.url) window.location.href = result.url;
      else if (result.sessionId) {
        const redirect = await stripe.redirectToCheckout({ sessionId: result.sessionId });
        if (redirect.error) throw new Error('Checkout unavailable');
      } else throw new Error('Checkout unavailable');
    } catch {
      setError('Secure checkout is temporarily unavailable. Please try again later or contact support.');
    } finally {
      setProcessing(false);
    }
  };

  if (subHook.loading) return <div className="p-8 text-center">Loading subscription...</div>;

  if (!subHook.subscription) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-black text-white rounded-3xl p-8 border-2 text-center" style={{ borderColor: company.primaryColor }}>
          {logoUrl && <img src={logoUrl} alt="Company logo" className="w-20 h-20 mx-auto bg-white rounded-2xl p-2 mb-4 object-contain" onError={(e: any) => e.target.style.display = 'none'} />}
          <h2 className="text-2xl font-black" style={{ color: company.primaryColor }}>Your Subscription</h2>
          <p className="text-sm text-gray-300 mt-2">${subHook.plan.price}/{subHook.plan.interval} after a {subHook.plan.trialDays}-day free trial.</p>
          <button onClick={handleStartTrial} className="mt-6 w-full py-4 rounded-xl font-black text-black text-lg" style={{ background: company.primaryColor }}>Start {subHook.plan.trialDays}-Day Free Trial</button>
          <button onClick={() => setShowPayment(true)} disabled={!hasCheckout} className="mt-3 w-full py-4 rounded-xl font-black text-white text-lg bg-indigo-600 disabled:opacity-50">
            Continue to Secure Subscription Checkout
          </button>
          {!hasCheckout && <p className="text-xs text-gray-400 mt-3">Checkout is temporarily unavailable. Please contact support.</p>}
          {showPayment && <PaymentOptions paymentLink={paymentLink} hasPriceCheckout={!!publishableKey && !!priceId} processing={processing} error={error} onPriceCheckout={handlePriceIdCheckout} onClose={() => setShowPayment(false)} price={subHook.plan.price} />}
        </div>
      </div>
    );
  }

  const sub = subHook.subscription;
  const trialExpired = subHook.isTrial && subHook.daysLeftInTrial <= 0;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <section className="bg-black text-white rounded-2xl p-6 border-2 flex items-center gap-4" style={{ borderColor: company.primaryColor }}>
        {logoUrl && <img src={logoUrl} alt="Company logo" className="w-14 h-14 bg-white rounded-xl p-2 object-contain" onError={(e: any) => e.target.style.display = 'none'} />}
        <div>
          <h2 className="text-xl font-black" style={{ color: company.primaryColor }}>Billing & Subscription</h2>
          <p className="text-sm text-gray-300">{company.name}</p>
          <p className="text-xs text-gray-400">${sub.price}/{sub.plan === 'yearly' ? 'year' : 'month'}</p>
        </div>
      </section>

      {subHook.isTrial && (
        <section className={`rounded-2xl p-6 border-2 ${trialExpired ? 'bg-amber-50 border-amber-300' : 'bg-blue-50 border-blue-300'}`}>
          <h3 className="font-black text-lg">{trialExpired ? 'Free trial ended' : `Free trial active — ${subHook.daysLeftInTrial} days left`}</h3>
          <p className="text-sm mt-2 text-gray-700">
            {trialExpired ? 'Choose the secure checkout option below to continue using your subscription.' : `Your trial ends ${new Date(sub.trialEnd).toLocaleDateString()}. No payment is due during the trial.`}
          </p>
          {!trialExpired && <div className="mt-4 w-full bg-gray-200 rounded-full h-2"><div className="h-2 rounded-full bg-blue-500" style={{ width: `${subHook.trialProgress}%` }} /></div>}
          <button onClick={() => setShowPayment(true)} disabled={!hasCheckout} className="mt-4 px-6 py-3 rounded-xl font-black text-white bg-indigo-600 disabled:opacity-50">
            {hasCheckout ? `Subscribe — $${subHook.plan.price}/year` : 'Checkout Temporarily Unavailable'}
          </button>
          {!hasCheckout && <p className="text-xs text-gray-600 mt-2">Please contact support for subscription assistance.</p>}
        </section>
      )}

      {subHook.isActive && (
        <section className="bg-green-50 border-2 border-green-300 rounded-2xl p-6">
          <h3 className="font-black text-lg text-green-800">Subscription Active</h3>
          <p className="text-sm text-green-700 mt-1">{sub.isLifetime ? 'Lifetime access' : `Active until ${sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toLocaleDateString() : 'renewal'}`}</p>
          {!sub.isLifetime && portalLink && <a href={portalLink} target="_blank" rel="noreferrer" className="inline-block mt-4 px-5 py-3 rounded-xl bg-black text-white text-sm font-bold">Manage Subscription</a>}
        </section>
      )}

      {!subHook.isTrial && !subHook.isActive && (
        <section className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-6">
          <h3 className="font-black text-lg">Subscription required</h3>
          <p className="text-sm mt-2 text-gray-700">Continue with secure checkout to restore your subscription.</p>
          <button onClick={() => setShowPayment(true)} disabled={!hasCheckout} className="mt-4 px-6 py-3 rounded-xl font-black text-white bg-indigo-600 disabled:opacity-50">Continue to Secure Checkout</button>
        </section>
      )}

      {showPayment && <PaymentOptions paymentLink={paymentLink} hasPriceCheckout={!!publishableKey && !!priceId} processing={processing} error={error} onPriceCheckout={handlePriceIdCheckout} onClose={() => setShowPayment(false)} price={subHook.plan.price} />}

      {success && <div className="fixed bottom-4 right-4 bg-green-600 text-white px-6 py-4 rounded-2xl shadow-2xl z-50"><p className="font-black">Payment confirmed</p><p className="text-xs">Your subscription is active.</p></div>}
      {error && !showPayment && <div className="bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-xl p-3">{error}</div>}
    </div>
  );
}

function PaymentOptions({ paymentLink, hasPriceCheckout, processing, error, onPriceCheckout, onClose, price }: {
  paymentLink?: string;
  hasPriceCheckout: boolean;
  processing: boolean;
  error: string | null;
  onPriceCheckout: () => void;
  onClose: () => void;
  price: number;
}) {
  return (
    <section className="mt-5 bg-white text-gray-900 rounded-2xl border-2 p-5 text-left space-y-3" style={{ borderColor: '#d1d5db' }}>
      <h3 className="font-black text-lg">Secure Subscription Checkout</h3>
      <p className="text-sm text-gray-600">${price}/year</p>
      {paymentLink ? (
        <a href={paymentLink} target="_blank" rel="noreferrer" className="block w-full py-4 rounded-xl font-black text-white text-center bg-indigo-600">Continue to Payment</a>
      ) : hasPriceCheckout ? (
        <button onClick={onPriceCheckout} disabled={processing} className="w-full py-4 rounded-xl font-black text-white bg-indigo-600 disabled:opacity-50">{processing ? 'Opening secure checkout…' : 'Continue to Payment'}</button>
      ) : (
        <p className="text-sm text-gray-600">Secure checkout is temporarily unavailable. Please contact support.</p>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button onClick={onClose} className="w-full py-2 rounded-xl bg-gray-100 text-sm font-bold">Close</button>
    </section>
  );
}
