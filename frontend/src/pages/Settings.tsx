import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Building2, User2, ShieldCheck, Mail, Phone, Calendar } from 'lucide-react';

const Settings: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        
        {/* Profile Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide mb-6 flex items-center gap-1.5">
            <User2 className="h-4.5 w-4.5 text-slate-400" />
            User Profile Settings
          </h3>
          
          <div className="space-y-4">
            
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/40 dark:border-slate-800/30">
                <User2 className="h-5 w-5 text-slate-500" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Username</p>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{user?.username}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/40 dark:border-slate-800/30">
                <Mail className="h-5 w-5 text-slate-500" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Email Address</p>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{user?.email || 'N/A'}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/40 dark:border-slate-800/30">
                <ShieldCheck className="h-5 w-5 text-slate-500" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Analyst Role</p>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300 capitalize">{user?.role.toLowerCase()}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/40 dark:border-slate-800/30">
                <Phone className="h-5 w-5 text-slate-500" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Phone Contact</p>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{user?.phone || 'Not configured'}</p>
              </div>
            </div>

          </div>
        </div>

        {/* Organization Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide mb-6 flex items-center gap-1.5">
            <Building2 className="h-4.5 w-4.5 text-slate-400" />
            Organization Parameters
          </h3>

          <div className="space-y-4">
            
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/40 dark:border-slate-800/30">
                <Building2 className="h-5 w-5 text-slate-500" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Company Name</p>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{user?.organization_detail?.name || 'N/A'}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/40 dark:border-slate-800/30">
                <Calendar className="h-5 w-5 text-slate-500" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Industry Sector</p>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{user?.organization_detail?.industry_sector || 'Global Manufacturing'}</p>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
              <p><strong>Tenant Isolation Scope:</strong> Your user profile is linked to a single organization tenant. Cross-organization reading and writing are prevented at database ORM managers levels.</p>
            </div>

          </div>
        </div>

      </div>

    </div>
  );
};

export default Settings;
