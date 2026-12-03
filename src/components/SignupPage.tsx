import { useState, useRef } from 'react';
import type { CompanyInfo, UserRole } from '../types';
import { APP_INFO } from '../types';
import { fileToDataUrl } from '../hooks/useCompanyInfo';

interface SignupData {
  company: CompanyInfo;
  admin: {
    username: string;
    password: string;
    displayName: string;
    email: string;
  };
}

/** Field label with required marker or "(optional)" tag */
function FieldLabel({ text, required, htmlFor }: { text: string; required?: boolean; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-black mb-1">
      {text}{' '}
      {required ? (
        <span className="text-red-400">*</span>
      ) : (
        <span className="text-gray-500 font-bold text-[10px]">(optional)</span>
      )}
    </label>
  );
}

/** Small helper text under a field telling the user exactly what to enter */
function Helper({ children, error }: { children: React.ReactNode; error?: string }) {
  if (error) {
    return <p className="text-[11px] text-red-400 mt-1 leading-snug flex items-start gap-1"><span>⚠️</span><span>{error}</span></p>;
  }
  return <p className="text-[10px] text-gray-500 mt-1 leading-snug">{children}</p>;
}

const inputBase = 'w-full px-4 py-3 rounded-xl bg-zinc-900 border text-white outline-none transition focus:border-yellow-500';

export default function SignupPage({ onSignup, onBackToLogin, defaultCompanyName }: {
  onSignup: (data: SignupData) => Promise<{ success: boolean; message?: string }>;
  onBackToLogin: () => void;
  defaultCompanyName?: string;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [company, setCompany] = useState<CompanyInfo>({
    name: defaultCompanyName || '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: 'OH',
    zip: '',
    website: '',
    license: '',
    logoDataUrl: undefined,
    primaryColor: '#C5A032',
    secondaryColor: '#000000',
    tagline: '',
  });

  const [admin, setAdmin] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    displayName: '',
    email: '',
  });

  const setCompanyField = (key: keyof CompanyInfo, value: string) => {
    setCompany(c => ({ ...c, [key]: value }));
    setFieldErrors(f => { const n = { ...f }; delete n[key as string]; return n; });
  };

  const setAdminField = (key: keyof typeof admin, value: string) => {
    setAdmin(a => ({ ...a, [key]: value }));
    setFieldErrors(f => { const n = { ...f }; delete n['admin_' + key]; return n; });
  };

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('That logo file is too big. Please use an image under 5MB.');
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setLogoPreview(dataUrl);
      setCompany(c => ({ ...c, logoDataUrl: dataUrl }));
      setError(null);
    } catch {
      setError('We could not read that image. Try a PNG or JPG file.');
    }
  };

  const validateStep1 = () => {
    const errs: Record<string, string> = {};
    if (!company.name.trim()) errs.name = 'Enter your company name — this is printed on every estimate and invoice.';
    if (!company.phone.trim() && !company.email.trim()) {
      if (!company.phone.trim()) errs.phone = 'Add a phone number or an email (at least one is required).';
      if (!company.email.trim()) errs.email = 'Add an email address or a phone number (at least one is required).';
    }
    if (company.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(company.email.trim())) {
      errs.email = 'That email looks incomplete. Example: office@yourcompany.com';
    }
    if (company.phone.trim() && company.phone.replace(/\D/g, '').length < 7) {
      errs.phone = 'Phone needs at least 7 digits. Example: (380) 201-5143';
    }
    if (!company.city.trim()) errs.city = 'Enter the city you do business in. Example: Columbus';
    if (!company.state.trim()) errs.state = 'Enter your 2-letter state code. Example: OH';
    setFieldErrors(prev => ({ ...prev, ...errs }));
    return Object.keys(errs).length === 0;
  };

  const validateStep2 = () => {
    const errs: Record<string, string> = {};
    if (!admin.displayName.trim() || admin.displayName.trim().length < 2) {
      errs.admin_displayName = 'Enter the name you want shown on the account. Example: John Smith';
    }
    if (!admin.username.trim() || admin.username.trim().length < 3) {
      errs.admin_username = 'Username must be at least 3 characters — you will type this to sign in.';
    } else if (!/^[a-zA-Z0-9._-]+$/.test(admin.username.trim())) {
      errs.admin_username = 'Use only letters, numbers, dots, dashes or underscores (no spaces).';
    }
    if (!admin.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email.trim())) {
      errs.admin_email = 'Enter a real email address. Example: you@yourcompany.com';
    }
    if (admin.password.length < 6) {
      errs.admin_password = 'Password must be at least 6 characters.';
    }
    if (admin.password !== admin.confirmPassword) {
      errs.admin_confirmPassword = 'Passwords do not match. Type the same password again.';
    }
    setFieldErrors(prev => ({ ...prev, ...errs }));
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (validateStep1()) setStep(2);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const step1Ok = validateStep1();
    const step2Ok = validateStep2();
    if (!step1Ok) { setStep(1); return; }
    if (!step2Ok) return;
    setLoading(true);
    try {
      const res = await onSignup({
        company: {
          ...company,
          name: company.name.trim(),
          email: company.email.trim(),
          phone: company.phone.trim(),
          city: company.city.trim(),
          state: company.state.trim().toUpperCase() || 'OH',
          zip: company.zip.trim(),
          // Street address falls back to "City, ST" so documents still print a service area
          address: company.address.trim() || `${company.city.trim()}, ${(company.state.trim() || 'OH').toUpperCase()}`,
          website: company.website.trim(),
          license: company.license.trim(),
          tagline: company.tagline?.trim() || '',
        },
        admin: {
          username: admin.username.trim(),
          password: admin.password,
          displayName: admin.displayName.trim(),
          email: admin.email.trim(),
        }
      });
      if (!res.success) setError(res.message || 'Signup failed. Please try again.');
    } catch (err: any) {
      setError(err?.message || 'Something went wrong creating your account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const err = (k: string) => fieldErrors[k];

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: 'radial-gradient(circle at top, #1a1a1a 0%, #000000 80%)' }}>
      <div className="w-full max-w-2xl">
        {/* App Branding Header */}
        <div className="flex flex-col items-center mb-6">
          <img src="/app-logo.png" alt="Asphalt Assistant" className="w-20 h-20 object-contain rounded-xl bg-white p-2 shadow-lg" onError={(e:any)=>e.target.src='/asphalt-assistant-logo.png'} />
          <h2 className="font-black text-xl mt-3 tracking-tight"><span style={{ color: '#C0C0C0' }}>ASPHALT</span> <span style={{ color: '#FF8C00' }}>ASSISTANT</span></h2>
          <p className="text-[10px] tracking-[0.2em] text-gray-500 font-bold">{APP_INFO.tagline.toUpperCase()}</p>
        </div>
        <div className="bg-black border-2 rounded-3xl p-6 md:p-8 shadow-2xl" style={{ borderColor: company.primaryColor || '#C5A032' }}>
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-white p-2 flex items-center justify-center border" style={{ borderColor: company.primaryColor || '#C5A032' }}>
                {logoPreview || company.logoDataUrl ? (
                  <img src={logoPreview || company.logoDataUrl} alt="logo" className="w-full h-full object-contain" />
                ) : (
                  <span className="text-xl">🏢</span>
                )}
              </div>
              <div>
                <h1 className="font-black text-lg" style={{ color: company.primaryColor || '#C5A032' }}>
                  {step === 1 ? 'Create Company Account' : 'Create Your Owner Login'}
                </h1>
                <p className="text-xs text-gray-400">
                  {step === 1 ? 'White-label — your company info brands the whole app' : 'This is the login you will use to sign in'}
                </p>
              </div>
            </div>
            <button onClick={onBackToLogin} className="text-xs px-3 py-1.5 rounded-full bg-zinc-800 text-gray-400 hover:text-white border border-zinc-700">Back to Login</button>
          </div>

          {/* Progress */}
          <div className="flex gap-2 mb-3">
            <div className={`flex-1 h-1.5 rounded-full ${step >= 1 ? 'bg-yellow-500' : 'bg-zinc-800'}`} />
            <div className={`flex-1 h-1.5 rounded-full ${step >= 2 ? 'bg-yellow-500' : 'bg-zinc-800'}`} />
          </div>
          <p className="text-xs font-black tracking-widest text-gray-500 mb-1">STEP {step} OF 2: {step === 1 ? 'COMPANY INFORMATION' : 'OWNER ACCOUNT'}</p>
          <p className="text-[11px] text-gray-500 mb-6 leading-snug">
            {step === 1
              ? 'Fill in your business details below. Fields marked * are required; everything else can be added later in Company Settings.'
              : 'Set up the first (owner) login for your company. You can add crew members with limited access later in Users.'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {step === 1 && (
              <>
                {/* Logo Upload */}
                <div className="bg-zinc-900 rounded-2xl p-4 border border-zinc-800">
                  <label className="block text-xs font-black tracking-widest text-gray-400 mb-3">
                    COMPANY LOGO <span className="text-gray-500 font-bold text-[10px]">(optional)</span>
                  </label>
                  <div className="flex gap-4 items-start">
                    <div className="w-24 h-24 rounded-xl bg-white border-2 flex items-center justify-center overflow-hidden" style={{ borderColor: company.primaryColor || '#C5A032' }}>
                      {logoPreview || company.logoDataUrl ? (
                        <img src={logoPreview || company.logoDataUrl} alt="logo" className="w-full h-full object-contain p-2" />
                      ) : (
                        <span className="text-3xl">🛣️</span>
                      )}
                    </div>
                    <div className="flex-1">
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                      <button type="button" onClick={() => fileInputRef.current?.click()} className="px-4 py-2 rounded-xl bg-white text-black text-xs font-black border">📁 Upload Logo</button>
                      <Helper>Image file (PNG, JPG or SVG), up to 5MB, transparent background works best. This logo goes on your estimates, invoices and contracts. Leave it empty and we'll show a simple placeholder instead.</Helper>
                      {(logoPreview || company.logoDataUrl) && <button type="button" onClick={()=>{setLogoPreview(null); setCompany(c=>({...c, logoDataUrl: undefined}))}} className="text-[11px] text-red-400 mt-2">Remove logo</button>}
                    </div>
                  </div>
                </div>

                <div>
                  <FieldLabel text="COMPANY NAME" required htmlFor="company-name" />
                  <input
                    id="company-name"
                    value={company.name}
                    onChange={e=>setCompanyField('name', e.target.value)}
                    placeholder="Your Paving & Sealcoating LLC"
                    autoComplete="organization"
                    className={inputBase}
                    style={{ borderColor: err('name') ? '#ef4444' : '#2a2a2a' }}
                  />
                  <Helper error={err('name')}>Exactly how your business is named. This prints on every estimate, invoice and contract.</Helper>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel text="BUSINESS PHONE" required htmlFor="company-phone" />
                    <input
                      id="company-phone"
                      type="tel"
                      inputMode="tel"
                      value={company.phone}
                      onChange={e=>setCompanyField('phone', e.target.value)}
                      placeholder="(555) 123-4567"
                      autoComplete="tel"
                      className={inputBase}
                      style={{ borderColor: err('phone') ? '#ef4444' : '#2a2a2a' }}
                    />
                    <Helper error={err('phone')}>The number customers call. This shows at the top of your printed estimates and invoices.</Helper>
                  </div>
                  <div>
                    <FieldLabel text="BUSINESS EMAIL" required htmlFor="company-email" />
                    <input
                      id="company-email"
                      type="email"
                      inputMode="email"
                      value={company.email}
                      onChange={e=>setCompanyField('email', e.target.value)}
                      placeholder="office@yourcompany.com"
                      autoComplete="email"
                      className={inputBase}
                      style={{ borderColor: err('email') ? '#ef4444' : '#2a2a2a' }}
                    />
                    <Helper error={err('email')}>Your business email address — the one you want customers replying to.</Helper>
                  </div>
                </div>

                <div>
                  <FieldLabel text="STREET ADDRESS" htmlFor="company-address" />
                  <input
                    id="company-address"
                    value={company.address}
                    onChange={e=>setCompanyField('address', e.target.value)}
                    placeholder="123 Industrial Pkwy"
                    autoComplete="street-address"
                    className={inputBase}
                    style={{ borderColor: '#2a2a2a' }}
                  />
                  <Helper>Just the street line — do not repeat city or ZIP here. If you leave it blank, documents will show "City, State" instead. If you work from a truck and have no shop address, leave this empty.</Helper>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-1">
                    <FieldLabel text="CITY" required htmlFor="company-city" />
                    <input
                      id="company-city"
                      value={company.city}
                      onChange={e=>setCompanyField('city', e.target.value)}
                      placeholder="Columbus"
                      autoComplete="address-level2"
                      className={inputBase}
                      style={{ borderColor: err('city') ? '#ef4444' : '#2a2a2a' }}
                    />
                    <Helper error={err('city')}>The main city you do business in.</Helper>
                  </div>
                  <div>
                    <FieldLabel text="STATE" required htmlFor="company-state" />
                    <input
                      id="company-state"
                      value={company.state}
                      onChange={e=>setCompanyField('state', e.target.value.toUpperCase().slice(0, 2))}
                      placeholder="OH"
                      maxLength={2}
                      autoComplete="address-level1"
                      className={inputBase}
                      style={{ borderColor: err('state') ? '#ef4444' : '#2a2a2a' }}
                    />
                    <Helper error={err('state')}>2-letter state code.</Helper>
                  </div>
                  <div>
                    <FieldLabel text="ZIP CODE" htmlFor="company-zip" />
                    <input
                      id="company-zip"
                      inputMode="numeric"
                      value={company.zip}
                      onChange={e=>setCompanyField('zip', e.target.value)}
                      placeholder="43215"
                      maxLength={10}
                      autoComplete="postal-code"
                      className={inputBase}
                      style={{ borderColor: '#2a2a2a' }}
                    />
                    <Helper>5-digit ZIP (or ZIP+4).</Helper>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel text="WEBSITE" htmlFor="company-website" />
                    <input
                      id="company-website"
                      inputMode="url"
                      value={company.website}
                      onChange={e=>setCompanyField('website', e.target.value)}
                      placeholder="www.yourcompany.com"
                      autoComplete="url"
                      className={inputBase}
                      style={{ borderColor: '#2a2a2a' }}
                    />
                    <Helper>Type it however you like — www.yourcompany.com or yourcompany.com. Leave blank if you don't have one.</Helper>
                  </div>
                  <div>
                    <FieldLabel text="LICENSE / REGISTRATION #" htmlFor="company-license" />
                    <input
                      id="company-license"
                      value={company.license}
                      onChange={e=>setCompanyField('license', e.target.value)}
                      placeholder="OH Contractor Lic #12345"
                      className={inputBase}
                      style={{ borderColor: '#2a2a2a' }}
                    />
                    <Helper>Your contractor or business license number. Only shows on documents if the estimate/invoice is set to include it.</Helper>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <FieldLabel text="BRAND COLOR (ACCENT)" htmlFor="company-primary" />
                    <div className="flex gap-2 items-center">
                      <input id="company-primary" type="color" value={company.primaryColor} onChange={e=>setCompanyField('primaryColor', e.target.value)} className="w-10 h-10 rounded-lg" />
                      <span className="text-xs text-gray-400">{company.primaryColor}</span>
                    </div>
                    <Helper>The accent color used for buttons and headers in your app — not on printed documents.</Helper>
                  </div>
                  <div>
                    <FieldLabel text="SECONDARY COLOR" htmlFor="company-secondary" />
                    <div className="flex gap-2 items-center">
                      <input id="company-secondary" type="color" value={company.secondaryColor} onChange={e=>setCompanyField('secondaryColor', e.target.value)} className="w-10 h-10 rounded-lg" />
                      <span className="text-xs text-gray-400">{company.secondaryColor}</span>
                    </div>
                    <Helper>Background/dark color used with your accent color. Black is fine.</Helper>
                  </div>
                  <div>
                    <FieldLabel text="TAGLINE" htmlFor="company-tagline" />
                    <input
                      id="company-tagline"
                      value={company.tagline || ''}
                      onChange={e=>setCompanyField('tagline', e.target.value)}
                      placeholder="Asphalt & Sealcoating"
                      className={inputBase + ' text-xs'}
                      style={{ borderColor: '#2a2a2a' }}
                    />
                    <Helper>A short phrase shown under your company name. Example: "Paving • Sealcoating • Striping".</Helper>
                  </div>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="bg-zinc-900 rounded-2xl p-4 border border-zinc-800">
                  <div className="flex gap-3 items-center">
                    {(logoPreview || company.logoDataUrl) ? <img src={logoPreview || company.logoDataUrl} alt="logo" className="w-12 h-12 bg-white rounded-xl p-1 object-contain" onError={(e:any)=>e.target.style.display='none'} /> : <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-xl">🏗️</div>}
                    <div>
                      <p className="font-black text-sm" style={{ color: company.primaryColor }}>{company.name || 'Your Company'}</p>
                      <p className="text-xs text-gray-400">{company.city || 'City'}, {company.state || 'ST'} • {company.phone || company.email || 'contact'}</p>
                    </div>
                  </div>
                </div>

                <div>
                  <FieldLabel text="YOUR FULL NAME" required htmlFor="admin-display-name" />
                  <input
                    id="admin-display-name"
                    value={admin.displayName}
                    onChange={e=>setAdminField('displayName', e.target.value)}
                    placeholder="John Smith"
                    autoComplete="name"
                    className={inputBase}
                    style={{ borderColor: err('admin_displayName') ? '#ef4444' : '#2a2a2a' }}
                  />
                  <Helper error={err('admin_displayName')}>The owner's real name. It shows on the dashboard and on jobs/documents as the person logged in — it is not your username.</Helper>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel text="USERNAME (WHAT YOU SIGN IN WITH)" required htmlFor="admin-username" />
                    <input
                      id="admin-username"
                      value={admin.username}
                      onChange={e=>setAdminField('username', e.target.value)}
                      placeholder="jsmith"
                      autoComplete="username"
                      autoCapitalize="none"
                      className={inputBase}
                      style={{ borderColor: err('admin_username') ? '#ef4444' : '#2a2a2a' }}
                    />
                    <Helper error={err('admin_username')}>Pick a short login name — at least 3 characters, letters and numbers only (no spaces). You will type this to sign in.</Helper>
                  </div>
                  <div>
                    <FieldLabel text="OWNER EMAIL (LOGIN RECOVERY)" required htmlFor="admin-email" />
                    <input
                      id="admin-email"
                      type="email"
                      inputMode="email"
                      value={admin.email}
                      onChange={e=>setAdminField('email', e.target.value)}
                      placeholder="you@yourcompany.com"
                      autoComplete="email"
                      className={inputBase}
                      style={{ borderColor: err('admin_email') ? '#ef4444' : '#2a2a2a' }}
                    />
                    <Helper error={err('admin_email')}>You can sign in with this email instead of your username, and it's used to recover the account.</Helper>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel text="PASSWORD" required htmlFor="admin-password" />
                    <input
                      id="admin-password"
                      type="password"
                      value={admin.password}
                      onChange={e=>setAdminField('password', e.target.value)}
                      placeholder="At least 6 characters"
                      autoComplete="new-password"
                      className={inputBase}
                      style={{ borderColor: err('admin_password') ? '#ef4444' : '#2a2a2a' }}
                    />
                    <Helper error={err('admin_password')}>Choose a password for signing in. Minimum 6 characters — longer is safer.</Helper>
                  </div>
                  <div>
                    <FieldLabel text="CONFIRM PASSWORD" required htmlFor="admin-confirm" />
                    <input
                      id="admin-confirm"
                      type="password"
                      value={admin.confirmPassword}
                      onChange={e=>setAdminField('confirmPassword', e.target.value)}
                      placeholder="Type the same password again"
                      autoComplete="new-password"
                      className={inputBase}
                      style={{ borderColor: err('admin_confirmPassword') ? '#ef4444' : '#2a2a2a' }}
                    />
                    <Helper error={err('admin_confirmPassword')}>Type your password a second time so we can catch typos.</Helper>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-green-950/50 to-blue-950/30 border border-green-800 rounded-xl p-4 text-xs">
                  <p className="font-black text-green-400 flex items-center gap-2">🎉 14-Day Free Trial, then $49.99/year</p>
                  <ul className="list-disc ml-4 mt-2 text-gray-300 space-y-1.5 text-[11px]">
                    <li><strong>No credit card needed</strong> to start — the trial begins the moment the account is created</li>
                    <li><strong>{company.name || 'Your company'}</strong> gets full access to every feature for 14 days</li>
                    <li>After the trial: <strong>$49.99/year</strong>, cancel anytime</li>
                    <li>Your owner login <strong>{admin.username || '...'}</strong> can add crew users and manage billing</li>
                    <li>Sign in with the same account on another phone and your customers, jobs, estimates and invoices stay in sync</li>
                  </ul>
                  <div className="mt-3 bg-black/50 rounded-xl p-2.5 border border-green-900/50 flex gap-2 items-center">
                    <span className="text-lg">💳</span>
                    <div><p className="font-black text-[11px] text-white">No payment info needed until the trial ends</p><p className="text-[10px] text-gray-400">$0 due today. You'll be prompted to add payment after 14 days.</p></div>
                  </div>
                </div>
              </>
            )}

            {error && <div className="bg-red-950/50 border border-red-800 text-red-300 text-sm rounded-xl p-3">{error}</div>}

            <div className="flex gap-3">
              {step === 2 && <button type="button" onClick={()=>setStep(1)} className="px-5 py-3 rounded-xl bg-zinc-800 text-white text-sm font-bold border border-zinc-700">← Back</button>}
              {step === 1 ? (
                <button type="button" onClick={handleNext} className="flex-1 py-3.5 rounded-xl font-black text-black" style={{ background: company.primaryColor || '#C5A032' }}>Next: Owner Account →</button>
              ) : (
                <button type="submit" disabled={loading} className="flex-1 py-3.5 rounded-xl font-black text-black disabled:opacity-50 flex items-center justify-center gap-2" style={{ background: company.primaryColor || '#C5A032' }}>
                  {loading ? <><span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></span> Creating...</> : `🚀 Create ${company.name || 'Company'} Account`}
                </button>
              )}
            </div>

            <p className="text-[10px] text-center text-gray-500">Your data is private to your account and synced to your secure cloud store so you can sign in on another device.</p>
          </form>
        </div>
      </div>
    </div>
  );
}
