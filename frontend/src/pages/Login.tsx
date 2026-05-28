import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldCheck, Lock, User, AlertCircle, Building2, Mail, CheckCircle2 } from 'lucide-react';
import api from '../services/api';

const Login: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  
  // Toggles between Sign In and Sign Up modes
  const [isRegister, setIsRegister] = useState(false);
  
  // Form fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  
  // Signup fields
  const [orgName, setOrgName] = useState('');
  const [industrySector, setIndustrySector] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (isRegister) {
        // Run organization sign up onboarding
        await api.post('/api/organizations/register-tenant/', {
          org_name: orgName,
          industry_sector: industrySector,
          username: signupUsername,
          email: signupEmail,
          password: signupPassword
        });
        
        setSuccess('Organization registered successfully! Authenticating your session...');
        // Automatically login the newly created user
        await login(signupUsername, signupPassword);
        navigate('/');
      } else {
        // Standard Sign In
        await login(username, password);
        navigate('/');
      }
    } catch (err: any) {
      setLoading(false);
      if (err.response && err.response.data) {
        // Compile DRF validation errors
        const errors = err.response.data;
        const messages = [];
        for (const key in errors) {
          messages.push(`${key}: ${errors[key]}`);
        }
        setError(messages.join(' | ') || 'Registration failed. Please check inputs.');
      } else {
        setError(isRegister ? 'Registration failed.' : 'Invalid credentials. Please try again.');
      }
    }
  };

  const fillCredentials = (role: 'analyst' | 'admin') => {
    setIsRegister(false);
    if (role === 'analyst') {
      setUsername('analyst_acme');
    } else {
      setUsername('admin_acme');
    }
    setPassword('Password123');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-12 dark:bg-slate-950">
      
      {/* Background patterns */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-brand-900/20 via-slate-900 to-slate-950 pointer-events-none" />

      <div className="relative w-full max-w-md space-y-8 rounded-2xl border border-slate-800 bg-slate-900/60 p-8 shadow-2xl backdrop-blur-xl">
        
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500 text-white font-bold shadow-lg shadow-brand-500/20">
            🌱
          </div>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-white">SustainIQ</h2>
          <p className="mt-1 text-sm text-slate-400">Enterprise ESG Ingestion & Audit Platform</p>
        </div>

        {/* Tab Selector */}
        <div className="flex rounded-lg bg-slate-950/60 p-1 border border-slate-800">
          <button
            onClick={() => { setIsRegister(false); setError(''); }}
            className={`flex-1 py-2 text-xs font-bold rounded-md transition ${!isRegister ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Sign In
          </button>
          <button
            onClick={() => { setIsRegister(true); setError(''); }}
            className={`flex-1 py-2 text-xs font-bold rounded-md transition ${isRegister ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Register Org
          </button>
        </div>

        {/* Error message */}
        {error && (
          <div className="flex items-center gap-2 rounded-lg bg-red-950/30 border border-red-500/20 p-4 text-xs font-semibold text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Success message */}
        {success && (
          <div className="flex items-center gap-2 rounded-lg bg-brand-950/30 border border-brand-500/20 p-4 text-xs font-semibold text-brand-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Form */}
        <form className="space-y-4" onSubmit={handleSubmit}>
          {isRegister ? (
            // Onboarding Sign Up Fields
            <div className="space-y-3.5">
              
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Company Name</label>
                <div className="relative mt-1">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <Building2 className="h-4 w-4 text-slate-500" />
                  </div>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="block w-full rounded-lg border border-slate-800 bg-slate-950/50 py-2 pl-10 pr-3 text-xs text-white focus:border-brand-500 focus:outline-none"
                    placeholder="e.g. EcoCorp Ltd"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Industry Sector</label>
                <input
                  type="text"
                  required
                  value={industrySector}
                  onChange={(e) => setIndustrySector(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-800 bg-slate-950/50 py-2 px-3 text-xs text-white focus:border-brand-500 focus:outline-none"
                  placeholder="e.g. Manufacturing, Logistics"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Admin Username</label>
                <div className="relative mt-1">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <User className="h-4 w-4 text-slate-500" />
                  </div>
                  <input
                    type="text"
                    required
                    value={signupUsername}
                    onChange={(e) => setSignupUsername(e.target.value)}
                    className="block w-full rounded-lg border border-slate-800 bg-slate-950/50 py-2 pl-10 pr-3 text-xs text-white focus:border-brand-500 focus:outline-none"
                    placeholder="e.g. eco_admin"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Admin Email</label>
                <div className="relative mt-1">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <Mail className="h-4 w-4 text-slate-500" />
                  </div>
                  <input
                    type="email"
                    required
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    className="block w-full rounded-lg border border-slate-800 bg-slate-950/50 py-2 pl-10 pr-3 text-xs text-white focus:border-brand-500 focus:outline-none"
                    placeholder="admin@ecocorp.com"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Admin Password</label>
                <div className="relative mt-1">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <Lock className="h-4 w-4 text-slate-500" />
                  </div>
                  <input
                    type="password"
                    required
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    className="block w-full rounded-lg border border-slate-800 bg-slate-950/50 py-2 pl-10 pr-3 text-xs text-white focus:border-brand-500 focus:outline-none"
                    placeholder="••••••••"
                  />
                </div>
              </div>

            </div>
          ) : (
            // Standard Sign In Fields
            <div className="space-y-4">
              
              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Username</label>
                <div className="relative mt-1">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <User className="h-4 w-4 text-slate-500" />
                  </div>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="block w-full rounded-lg border border-slate-800 bg-slate-950/50 py-2.5 pl-10 pr-3 text-sm text-white placeholder-slate-500 focus:border-brand-500 focus:outline-none"
                    placeholder="e.g. analyst_acme"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Password</label>
                <div className="relative mt-1">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <Lock className="h-4 w-4 text-slate-500" />
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full rounded-lg border border-slate-800 bg-slate-950/50 py-2.5 pl-10 pr-3 text-sm text-white placeholder-slate-500 focus:border-brand-500 focus:outline-none"
                    placeholder="••••••••"
                  />
                </div>
              </div>

            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="flex w-full justify-center rounded-lg bg-brand-600 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-500 focus:outline-none disabled:bg-brand-800 transition"
            >
              {loading ? 'Processing...' : isRegister ? 'Register & Log In' : 'Sign In'}
            </button>
          </div>
        </form>

        {/* Credentials Sandbox Helper */}
        {!isRegister && (
          <div className="border-t border-slate-800 pt-6">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-3 text-center">
              Demo Sandbox Accounts
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => fillCredentials('analyst')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800/40"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-brand-500" />
                <span>ESG Analyst</span>
              </button>
              <button
                onClick={() => fillCredentials('admin')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800/40"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-500" />
                <span>Org Admin</span>
              </button>
            </div>
          </div>
        )}

      </div>

    </div>
  );
};

export default Login;
