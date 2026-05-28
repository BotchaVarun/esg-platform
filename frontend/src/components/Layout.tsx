import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  BarChart3, 
  UploadCloud, 
  ListTodo, 
  History, 
  Settings, 
  LogOut, 
  Sun, 
  Moon, 
  ShieldAlert, 
  Database,
  Building2,
  User2
} from 'lucide-react';

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, darkMode, setDarkMode } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const menuItems = [
    { name: 'Overview', path: '/', icon: BarChart3 },
    { name: 'Upload Data', path: '/upload', icon: UploadCloud },
    { name: 'Review Queue', path: '/queue', icon: ListTodo },
    { name: 'Audit Trail', path: '/audit', icon: History },
    { name: 'Data Sources', path: '/sources', icon: Database },
    { name: 'Settings', path: '/settings', icon: Settings },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-900 transition-colors duration-200">
      
      {/* Sidebar */}
      <aside className="flex w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        
        {/* Logo and Brand */}
        <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-6 dark:border-slate-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white font-bold shadow-md shadow-brand-500/20">
            🌱
          </div>
          <div>
            <h1 className="font-bold text-slate-800 dark:text-slate-100 leading-tight">SustainIQ</h1>
            <p className="text-[10px] text-slate-400 font-medium tracking-wide uppercase">ESG Data Compliance</p>
          </div>
        </div>

        {/* Tenant Information */}
        <div className="mx-4 my-4 rounded-xl bg-slate-50 p-4 border border-slate-100 dark:bg-slate-900/50 dark:border-slate-800/30">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-brand-600 dark:text-brand-400" />
            <div className="overflow-hidden">
              <h4 className="truncate text-xs font-bold text-slate-800 dark:text-slate-200">
                {user?.organization_detail?.name || 'Acme Solutions'}
              </h4>
              <p className="truncate text-[10px] text-slate-400 dark:text-slate-500">
                {user?.organization_detail?.industry_sector || 'Global Sector'}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1.5 px-3">
          {menuItems.map((item) => {
            const isActive = location.pathname === item.path;
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                to={item.path}
                className={`flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
                  isActive 
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-400' 
                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-900/40'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* User Footer Profile */}
        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <User2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              </div>
              <div className="overflow-hidden">
                <h5 className="truncate text-xs font-bold text-slate-700 dark:text-slate-200">
                  {user?.username}
                </h5>
                <p className="truncate text-[10px] text-slate-400 font-medium capitalize">
                  {user?.role.toLowerCase()} User
                </p>
              </div>
            </div>
            
            {/* Dark Mode toggle */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
              title="Toggle Theme"
            >
              {darkMode ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>
          </div>

          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

      </aside>

      {/* Main Content Area */}
      <main className="flex flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-900">
        
        {/* Top Header */}
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-8 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {menuItems.find(i => i.path === location.pathname)?.name || 'Platform'}
            </h2>
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800"></div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500 tracking-wide uppercase dark:bg-slate-900 dark:text-slate-400">
              Active Tenant Isolation
            </span>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/20 dark:text-amber-400 border border-amber-200/30">
              <ShieldAlert className="h-4 w-4" />
              <span>Analyst Audit Mode</span>
            </div>
          </div>
        </header>

        {/* Content Wrapper */}
        <div className="flex-1 overflow-y-auto px-8 py-6">
          {children}
        </div>

      </main>

    </div>
  );
};

export default Layout;
