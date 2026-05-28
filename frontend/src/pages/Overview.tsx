import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell
} from 'recharts';
import { 
  TrendingUp, 
  AlertTriangle, 
  CheckCircle, 
  Lock, 
  Upload,
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import api from '../services/api';


const Overview: React.FC = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalEmissions: 0,
    pendingReview: 0,
    suspiciousCount: 0,
    lockedCount: 0,
    totalCount: 0
  });

  const [scopeData, setScopeData] = useState<any[]>([]);
  const [trendData, setTrendData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      // Fetch emission records to aggregate statistics
      const response = await api.get('/api/emission-records/');
      const records = response.data;

      if (records.length === 0) {
        setLoading(false);
        return;
      }

      let total = 0;
      let pending = 0;
      let suspicious = 0;
      let locked = 0;
      
      const scopes: Record<string, number> = { SCOPE_1: 0, SCOPE_2: 0, SCOPE_3: 0 };
      const monthlyData: Record<string, number> = {};

      records.forEach((rec: any) => {
        const co2e = parseFloat(rec.co2e_kg);
        total += co2e;
        
        if (rec.status === 'VALIDATED') pending++;
        if (rec.status === 'SUSPICIOUS') suspicious++;
        if (rec.status === 'LOCKED_FOR_AUDIT') locked++;

        const scope = rec.normalized_record_detail?.scope;
        if (scope && scope in scopes) {
          scopes[scope] += co2e;
        }

        const dateStr = rec.normalized_record_detail?.data_date;
        if (dateStr) {
          const date = new Date(dateStr);
          const monthName = date.toLocaleString('default', { month: 'short', year: '2-digit' });
          monthlyData[monthName] = (monthlyData[monthName] || 0) + co2e;
        }
      });

      setStats({
        totalEmissions: Math.round(total),
        pendingReview: pending,
        suspiciousCount: suspicious,
        lockedCount: locked,
        totalCount: records.length
      });

      // Format Scopes Pie Chart
      setScopeData([
        { name: 'Scope 1 (Direct)', value: Math.round(scopes.SCOPE_1), color: '#f97316' },
        { name: 'Scope 2 (Indirect Grid)', value: Math.round(scopes.SCOPE_2), color: '#3b82f6' },
        { name: 'Scope 3 (Procure & Travel)', value: Math.round(scopes.SCOPE_3), color: '#a855f7' }
      ]);

      // Format Trend Chart (sort months chronologically)
      const sortedMonths = Object.keys(monthlyData).sort((a, b) => {
        return new Date(a).getTime() - new Date(b).getTime();
      });
      setTrendData(sortedMonths.map(month => ({
        name: month,
        emissions: Math.round(monthlyData[month])
      })));

    } catch (err) {
      console.error('Failed to load dashboard statistics', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);


  return (
    <div className="space-y-6">
      
      {/* Overview Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        
        {/* Total Emissions Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Total Emissions</span>
            <TrendingUp className="h-5 w-5 text-brand-600 dark:text-brand-400" />
          </div>
          <div className="mt-4 flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-800 dark:text-slate-100">
              {stats.totalEmissions.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400 font-semibold">kg CO2e</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Aggregated carbon footprint metrics</p>
        </div>

        {/* Pending Review Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Pending Review</span>
            <CheckCircle className="h-5 w-5 text-blue-500" />
          </div>
          <div className="mt-4">
            <span className="text-2xl font-black text-slate-800 dark:text-slate-100">
              {stats.pendingReview}
            </span>
            <span className="text-xs text-slate-400 font-semibold ml-1.5">records</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Validated rows awaiting verification</p>
        </div>

        {/* Suspicious Flags Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Flagged Suspicious</span>
            <AlertTriangle className="h-5 w-5 text-amber-500" />
          </div>
          <div className="mt-4">
            <span className="text-2xl font-black text-slate-800 dark:text-slate-100">
              {stats.suspiciousCount}
            </span>
            <span className="text-xs text-slate-400 font-semibold ml-1.5">warnings</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Outliers & duplication validation failures</p>
        </div>

        {/* Locked Audited Ratio Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Compliance Audit Ratio</span>
            <Lock className="h-5 w-5 text-slate-700 dark:text-slate-400" />
          </div>
          <div className="mt-4 flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-800 dark:text-slate-100">
              {stats.totalCount > 0 ? Math.round((stats.lockedCount / stats.totalCount) * 100) : 0}
            </span>
            <span className="text-xs font-semibold text-slate-400">% Locked</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">{stats.lockedCount} of {stats.totalCount} total rows audited</p>
        </div>

      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        
        {/* Area Trend Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 lg:col-span-2">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide mb-6">
            Monthly Emissions Trend
          </h3>
          <div className="h-80 w-full">
            {loading ? (
              <div className="flex h-full items-center justify-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"></div>
              </div>
            ) : trendData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400 italic">
                No activity data available to generate trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorEmissions" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" className="dark:stroke-slate-800" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#0f172a', 
                      borderRadius: '8px', 
                      border: 'none',
                      fontSize: '12px',
                      color: '#fff'
                    }}
                  />
                  <Area type="monotone" dataKey="emissions" stroke="#22c55e" strokeWidth={2} fillOpacity={1} fill="url(#colorEmissions)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Scope Split Pie Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide mb-6">
            Emissions Scope Breakdown
          </h3>
          <div className="h-80 w-full flex flex-col justify-center">
            {loading ? (
              <div className="flex h-full items-center justify-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"></div>
              </div>
            ) : scopeData.length === 0 || scopeData.every(d => d.value === 0) ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400 italic">
                No emission records available.
              </div>
            ) : (
              <div className="h-full flex flex-col justify-between">
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={scopeData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {scopeData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => `${value.toLocaleString()} kg CO2e`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  {scopeData.map((s, idx) => (
                    <div key={idx} className="text-center">
                      <div className="text-[10px] font-bold text-slate-400 truncate">{s.name.split(' ')[0]} {s.name.split(' ')[1]}</div>
                      <div className="text-xs font-black text-slate-700 dark:text-slate-300 mt-0.5">{s.value.toLocaleString()}</div>
                      <div className="mt-1 h-1.5 rounded-full mx-auto w-8" style={{ backgroundColor: s.color }}></div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Quick Launch Actions & Active Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        
        {/* Quick Launch Cards */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 lg:col-span-2">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide mb-4">
            Compliance Task Board
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Action 1 */}
            <div 
              onClick={() => navigate('/queue')}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/50 p-4 hover:bg-slate-50 cursor-pointer transition dark:border-slate-800 dark:bg-slate-900/40 dark:hover:bg-slate-900/70"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Pending Review Queue</h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">{stats.pendingReview} records awaiting compliance approval</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400" />
            </div>

            {/* Action 2 */}
            <div 
              onClick={() => navigate('/upload')}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/50 p-4 hover:bg-slate-50 cursor-pointer transition dark:border-slate-800 dark:bg-slate-900/40 dark:hover:bg-slate-900/70"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400">
                  <Upload className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Ingest Activity Logs</h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">Upload new ERP exports or Utility bills</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400" />
            </div>

          </div>
        </div>

        {/* Audit Trail quick summary */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide mb-3">
              Organization Integrity Status
            </h3>
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-xs border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="text-slate-400 font-semibold">Tenant ID</span>
                <span className="font-mono text-[10px] text-slate-500 truncate max-w-40 bg-slate-100 dark:bg-slate-900 px-1.5 py-0.5 rounded">
                  Isolated Sandbox
                </span>
              </div>
              <div className="flex items-center justify-between text-xs border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="text-slate-400 font-semibold">Immutable Logs</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                  Active
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-semibold">Calculations Standard</span>
                <span className="text-slate-700 dark:text-slate-300 font-semibold">
                  EPA / GHG Protocol
                </span>
              </div>
            </div>
          </div>
          <button 
            onClick={() => navigate('/audit')}
            className="mt-6 flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-100 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition"
          >
            Open Audit Trail View
          </button>
        </div>

      </div>

    </div>
  );
};

export default Overview;
