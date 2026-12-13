import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, KeyRound, Mail, MailCheck, ShieldCheck, Upload } from 'lucide-react';
import { Logo } from '../components/Logo';
import { ShareAPlateMap } from '../components/ShareAPlateMap';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import type { OrganizationType } from '../types/database';

export const LoginPage: React.FC = () => {
  const { currentUser, loading, sessionError, login, requestPasswordReset, resendConfirmationEmail } =
    useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [formError, setFormError] = useState<string | null>(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    return (
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error')
    );
  });
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);

  React.useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const authRedirectError =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    if (authRedirectError) {
      setFormError(authRedirectError);
    }
  }, [location.search, location.hash]);

  if (!loading && currentUser) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleResendConfirmation = async () => {
    if (!email.trim()) {
      setFormError('Enter your registered email address first, then click Resend Verification Email.');
      return;
    }
    setResending(true);
    setFormError(null);
    setResendSuccess(null);
    try {
      await resendConfirmationEmail(email);
      const okMsg = `Verification link resent to ${email.trim()}. Check your inbox and spam folder.`;
      setResendSuccess(okMsg);
      showToast('Verification email sent', 'success', okMsg);
    } catch (err) {
      const msg = (err as Error).message || 'Could not resend verification email.';
      setFormError(msg);
      showToast('Resend failed', 'error', msg);
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setResendSuccess(null);
    setSubmitting(true);
    try {
      if (resetMode) {
        await requestPasswordReset(email);
        showToast(
          'Password reset email sent',
          'success',
          'Check your email inbox for the Supabase password recovery link.'
        );
        setResetMode(false);
      } else {
        await login(email, password);
        showToast('Welcome back to ShareAPlate', 'success');
        navigate('/dashboard');
      }
    } catch (err) {
      const msg = (err as Error).message || 'Unable to sign in.';
      setFormError(msg);
      showToast('Authentication failed', 'error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col justify-center py-10 px-4">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-forest hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </Link>
          <Logo size="sm" />
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-7 shadow-card space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-brand-ink">
              {resetMode ? 'Recover Password' : 'Sign in to ShareAPlate'}
            </h1>
            <p className="mt-1 text-sm text-brand-muted">
              {resetMode
                ? 'Enter your registered email to receive password recovery instructions.'
                : 'Access your donor, NGO, or administrator workspace.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {(formError || sessionError) && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{formError || sessionError}</span>
                </div>
                {(formError || '').toLowerCase().includes('confirm') && (
                  <button
                    type="button"
                    disabled={resending}
                    onClick={() => void handleResendConfirmation()}
                    className="font-semibold text-brand-forest underline disabled:opacity-60"
                  >
                    {resending ? 'Sending verification link...' : 'Resend verification email'}
                  </button>
                )}
              </div>
            )}
            {resendSuccess && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                {resendSuccess}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-brand-ink mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="organization@example.com"
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-brand-forest focus:outline-none"
                />
              </div>
            </div>

            {!resetMode && (
              <div>
                <label className="block text-xs font-semibold text-brand-ink mb-1">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-forest py-2.5 text-sm font-semibold text-white hover:bg-brand-forestDark disabled:opacity-60 transition"
            >
              {submitting
                ? 'Please wait...'
                : resetMode
                  ? 'Send Recovery Email'
                  : 'Sign In'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setResetMode((v) => !v)}
              className="font-semibold text-brand-forest hover:underline"
            >
              {resetMode ? 'Back to Sign In' : 'Forgot password?'}
            </button>
            <button
              type="button"
              disabled={resending}
              onClick={() => void handleResendConfirmation()}
              className="font-semibold text-brand-muted hover:text-brand-forest hover:underline disabled:opacity-60"
            >
              {resending ? 'Sending...' : 'Resend verification'}
            </button>
            <Link to="/register" className="font-semibold text-brand-orangeDark hover:underline">
              Create organization account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const { updatePassword } = useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('Validation error', 'error', 'Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Validation error', 'error', 'Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await updatePassword(newPassword);
      showToast('Password updated', 'success', 'You can now continue with your new password.');
      navigate('/dashboard');
    } catch (err) {
      showToast('Password reset failed', 'error', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col justify-center py-10 px-4">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-forest hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
          </Link>
          <Logo size="sm" />
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-7 shadow-card space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-brand-ink">Set New Password</h1>
            <p className="mt-1 text-sm text-brand-muted">
              Enter your new password below to complete account recovery.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-brand-ink mb-1">
                New Password (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-forest focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-ink mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-forest focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-forest py-2.5 text-sm font-semibold text-white hover:bg-brand-forestDark disabled:opacity-60 transition"
            >
              {submitting ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'NGO' ? 'NGO' : 'DONOR';

  const { register, resendConfirmationEmail } = useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [role, setRole] = useState<'DONOR' | 'NGO'>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>(
    initialRole === 'NGO' ? 'NGO' : 'RESTAURANT'
  );
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [description, setDescription] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [docType, setDocType] = useState('TRUST_REGISTRATION');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  const handleRoleChange = (nextRole: 'DONOR' | 'NGO') => {
    setRole(nextRole);
    setOrgType(nextRole === 'NGO' ? 'NGO' : 'RESTAURANT');
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (password.length < 6) {
      const msg = 'Password must be at least 6 characters.';
      setFormError(msg);
      showToast('Validation error', 'error', msg);
      return;
    }
    if (orgName.trim().length < 2) {
      const msg = 'Organization name must be at least 2 characters.';
      setFormError(msg);
      showToast('Validation error', 'error', msg);
      return;
    }
    if ((contactPerson || fullName).trim().length < 2) {
      const msg = 'Contact person name must be at least 2 characters.';
      setFormError(msg);
      showToast('Validation error', 'error', msg);
      return;
    }
    if (role === 'NGO' && !registrationNumber.trim()) {
      const msg = 'NGO Registration / Trust ID is required for NGO accounts.';
      setFormError(msg);
      showToast('Validation error', 'error', msg);
      return;
    }
    setSubmitting(true);
    try {
      const result = await register({
        email,
        password,
        fullName,
        phone,
        role,
        orgName,
        orgType,
        registrationNumber,
        contactPerson: contactPerson || fullName,
        address,
        city,
        district,
        state: stateName,
        pinCode,
        latitude,
        longitude,
        description,
        verificationDocFile: docFile,
        verificationDocType: docType,
      });

      if (result.emailConfirmationRequired) {
        setConfirmationEmail(email.trim());
        setResendStatus(null);
        showToast(
          'Confirm your email address',
          'info',
          `Verification link sent to ${email.trim()}. Please confirm before signing in.`
        );
        return;
      }

      showToast(
        'Organization registered',
        'success',
        role === 'NGO'
          ? 'Your NGO verification request is now Pending administrator approval.'
          : 'Your Donor account is ready!'
      );
      navigate(role === 'NGO' ? '/ngo' : '/donor');
    } catch (err) {
      const msg = (err as Error).message || 'Registration failed.';
      setFormError(msg);
      showToast('Registration failed', 'error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!confirmationEmail) return;
    setResending(true);
    setResendStatus(null);
    try {
      await resendConfirmationEmail(confirmationEmail);
      const msg = `Verification email resent to ${confirmationEmail}. Please check your inbox and spam folder.`;
      setResendStatus(msg);
      showToast('Verification email resent', 'success', msg);
    } catch (err) {
      const msg = (err as Error).message || 'Failed to resend verification email.';
      setResendStatus(`Resend error: ${msg}`);
      showToast('Resend failed', 'error', msg);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg py-8 px-4">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-forest hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </Link>
          <Logo size="sm" />
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-6 sm:p-8 shadow-card space-y-6">
          {confirmationEmail ? (
            <div className="py-6 text-center space-y-4 max-w-lg mx-auto">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-brand-forest">
                <MailCheck className="h-7 w-7" />
              </div>
              <h1 className="font-display text-2xl font-bold text-brand-ink">
                Verify Your Email Before Signing In
              </h1>
              <p className="text-sm text-brand-muted leading-relaxed">
                We sent a confirmation link to <strong>{confirmationEmail}</strong>. Please open
                that email and click the verification link first—you cannot sign in until your email
                address is confirmed.
              </p>
              <div className="rounded-xl border border-emerald-100 bg-brand-bg p-4 text-xs text-brand-muted text-left space-y-1.5">
                <p className="font-semibold text-brand-ink">What happens next:</p>
                <p>1. Click the verification link in your email inbox (check Spam/Junk too).</p>
                <p>
                  2. Return to ShareAPlate and sign in with your email and password—your
                  organization profile will finish activating automatically.
                </p>
                {role === 'NGO' && docFile && (
                  <p>
                    3. Note: Because file uploads require an authenticated session, please keep{' '}
                    <strong>{docFile.name}</strong> handy to re-attach on your NGO profile if
                    needed.
                  </p>
                )}
                <p className="text-[11px] text-amber-800 pt-1">
                  If no email arrives, Supabase&apos;s built-in email service limits delivery to 2
                  emails per hour without Custom SMTP, or this address may already exist in Auth.
                </p>
              </div>
              {resendStatus && (
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    resendStatus.startsWith('Resend error:')
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  {resendStatus}
                </div>
              )}
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  to="/login"
                  className="rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forestDark transition"
                >
                  Go to Sign In
                </Link>
                <button
                  type="button"
                  disabled={resending}
                  onClick={() => void handleResend()}
                  className="rounded-xl border border-brand-forest px-5 py-2.5 text-sm font-semibold text-brand-forest hover:bg-emerald-50 disabled:opacity-60 transition"
                >
                  {resending ? 'Resending...' : 'Resend Verification Email'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmationEmail(null)}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-brand-ink hover:bg-slate-50 transition"
                >
                  Back to Registration
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-brand-ink">
                  Register Your Organization
                </h1>
                <p className="text-sm text-brand-muted">
                  Select whether you are donating surplus food or receiving it as a verified NGO.
                  Administrator accounts cannot be self-registered.
                </p>
              </div>

          {/* Account Type Toggle */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleRoleChange('DONOR')}
              className={`rounded-xl border-2 p-4 text-left transition ${
                role === 'DONOR'
                  ? 'border-brand-forest bg-emerald-50/70'
                  : 'border-slate-200 hover:border-emerald-200'
              }`}
            >
              <p className="text-sm font-bold text-brand-ink">Food Donor</p>
              <p className="text-xs text-brand-muted mt-0.5">
                Restaurants, hotels, canteens, venues, supermarkets
              </p>
            </button>
            <button
              type="button"
              onClick={() => handleRoleChange('NGO')}
              className={`rounded-xl border-2 p-4 text-left transition ${
                role === 'NGO'
                  ? 'border-brand-forest bg-emerald-50/70'
                  : 'border-slate-200 hover:border-emerald-200'
              }`}
            >
              <p className="text-sm font-bold text-brand-ink">NGO / Recipient</p>
              <p className="text-xs text-brand-muted mt-0.5">
                Charitable trusts, community kitchens, food banks
              </p>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Your Full Name *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Work Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Password (min 6 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone Number *</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-4">
              <h2 className="text-sm font-bold text-brand-ink">Organization Details</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Organization Name *</label>
                  <input
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Organization Type *</label>
                  <select
                    value={orgType}
                    onChange={(e) => setOrgType(e.target.value as OrganizationType)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-brand-forest focus:outline-none"
                  >
                    {role === 'DONOR' ? (
                      <>
                        <option value="RESTAURANT">Restaurant</option>
                        <option value="HOTEL_HOSTEL">Hotel / Hostel</option>
                        <option value="WEDDING_VENUE">Wedding / Banquet Venue</option>
                        <option value="COLLEGE_CANTEEN">College Canteen</option>
                        <option value="FOOD_RETAILER">Food Retailer</option>
                        <option value="SUPERMARKET">Supermarket</option>
                      </>
                    ) : (
                      <>
                        <option value="NGO">Registered NGO</option>
                        <option value="CHARITY">Charitable Trust</option>
                        <option value="COMMUNITY_KITCHEN">Community Kitchen</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Primary Contact Person *</label>
                  <input
                    required
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Coordinator name"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {role === 'NGO' ? 'NGO Registration / Trust ID *' : 'FSSAI / Business ID (Optional)'}
                  </label>
                  <input
                    required={role === 'NGO'}
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Street Address *</label>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">City *</label>
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">District *</label>
                  <input
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">State *</label>
                  <input
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">PIN Code *</label>
                  <input
                    required
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Organization Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your kitchen, redistribution capacity, or communities served..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                />
              </div>
            </div>

            {role === 'NGO' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-brand-ink">
                  <ShieldCheck className="h-4 w-4 text-brand-orangeDark" />
                  NGO Verification Submission
                </div>
                <p className="text-xs text-brand-muted">
                  Unverified NGOs can complete their profile and explore listings, but cannot
                  request or accept donations until approved by a ShareAPlate administrator.
                </p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Document Type</label>
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="TRUST_REGISTRATION">Trust / Society Registration</option>
                      <option value="TAX_EXEMPTION_CERT">Tax Exemption / 80G Certificate</option>
                      <option value="MUNICIPAL_PERMIT">Municipal Food Relief Permit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Upload Verification Document
                    </label>
                    <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs cursor-pointer hover:border-brand-forest">
                      <Upload className="h-4 w-4 text-brand-forest" />
                      <span className="truncate">
                        {docFile ? docFile.name : 'Choose PDF or image...'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="hidden"
                        onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <p className="text-xs font-semibold text-brand-ink">
                Optional: Pin Organization Location on Map (for accurate Haversine matching)
              </p>
              <ShareAPlateMap
                pickerMode
                pickedCoords={{ lat: latitude, lng: longitude }}
                onPickCoords={(lat, lng) => {
                  setLatitude(lat);
                  setLongitude(lng);
                }}
                heightClass="h-56"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-forest py-3 text-sm font-semibold text-white hover:bg-brand-forestDark disabled:opacity-60 transition"
            >
              {submitting ? 'Creating Account...' : 'Complete Registration'}
            </button>
          </form>

          <p className="text-center text-xs text-brand-muted">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-brand-forest hover:underline">
              Sign in here
            </Link>
          </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
