import React, { useState } from 'react';
import { Cloud, ShieldCheck, Users, LogIn } from 'lucide-react';
import { apiRequest, setToken } from '../api';

export default function AuthView({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'join'
  const [form, setForm] = useState({
    tenantName: '',
    inviteCode: '',
    name: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let res;
      if (mode === 'login') {
        res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: form.email, password: form.password }),
        });
      } else if (mode === 'signup') {
        res = await apiRequest('/api/auth/signup-tenant', {
          method: 'POST',
          body: JSON.stringify({
            tenantName: form.tenantName,
            name: form.name,
            email: form.email,
            password: form.password,
          }),
        });
      } else {
        res = await apiRequest('/api/auth/join-tenant', {
          method: 'POST',
          body: JSON.stringify({
            inviteCode: form.inviteCode,
            name: form.name,
            email: form.email,
            password: form.password,
          }),
        });
      }
      setToken(res.token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fillEvaluatorDemo = () => {
    setMode('login');
    setForm((prev) => ({
      ...prev,
      email: 'evaluator@abes.ac.in',
      password: 'CampusDrive2026!',
    }));
    setError('');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-blue-700 text-white px-6 py-6">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-7 h-7 text-blue-200" />
            <h1 className="text-2xl font-bold tracking-tight">CampusDrive</h1>
          </div>
          <p className="text-blue-100 text-sm mt-1">
            Multi-tenant SaaS file vault for ABES clubs &amp; departments
          </p>
        </div>

        <div className="flex border-b border-slate-200 text-sm font-medium">
          {[
            { id: 'login', label: 'Sign In', icon: LogIn },
            { id: 'signup', label: 'Create Club', icon: ShieldCheck },
            { id: 'join', label: 'Join Invite', icon: Users },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMode(id);
                setError('');
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-3 transition ${
                mode === id
                  ? 'text-blue-700 border-b-2 border-blue-700 bg-blue-50/40'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Club or Department Name (Tenant)
              </label>
              <input
                type="text"
                required
                placeholder="e.g., ABES Cloud Club"
                value={form.tenantName}
                onChange={(e) => setForm({ ...form, tenantName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          {mode === 'join' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Tenant Invite Code
              </label>
              <input
                type="text"
                required
                placeholder="e.g., ABES-CLOUD1"
                value={form.inviteCode}
                onChange={(e) => setForm({ ...form, inviteCode: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          {mode !== 'login' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Your Full Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Abhishek Singh"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              placeholder="name@abes.ac.in"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="Minimum 6 characters"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold rounded-lg text-sm transition"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In to Vault'
              : mode === 'signup'
              ? 'Create Tenant & Become Owner'
              : 'Join Tenant as Member'}
          </button>

          {mode === 'login' && (
            <div className="pt-2 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={fillEvaluatorDemo}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
              >
                Use Evaluator Test Login (evaluator@abes.ac.in)
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
