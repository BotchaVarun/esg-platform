import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { History, Calendar, User, ChevronDown, ChevronUp } from 'lucide-react';

interface UserDetail {
  username: string;
}

interface AuditLog {
  id: string;
  user_detail: UserDetail | null;
  action_type: 'CREATE' | 'UPDATE' | 'DELETE';
  model_name: string;
  target_id: string;
  changes: Record<string, [any, any]>;
  timestamp: string;
}

const AuditHistory: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');
  const [modelFilter, setModelFilter] = useState('');
  
  // Expanded log indices for viewing JSON diffs
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      let query = '';
      if (actionFilter) query += `?action_type=${actionFilter}`;
      if (modelFilter) query += `${query ? '&' : '?'}model_name=${modelFilter}`;
      
      const response = await api.get<AuditLog[]>(`/api/audit-logs/${query}`);
      setLogs(response.data);
    } catch (err) {
      console.error('Failed to load audit logs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [actionFilter, modelFilter]);

  const getActionColor = (action: string) => {
    switch (action) {
      case 'CREATE':
        return 'text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/20 border-emerald-200/20';
      case 'UPDATE':
        return 'text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-950/20 border-blue-200/20';
      case 'DELETE':
        return 'text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-950/20 border-red-200/20';
      default:
        return 'text-slate-600 bg-slate-50 dark:text-slate-400 dark:bg-slate-900 border-slate-200/20';
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Filters Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-slate-400" />
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm uppercase tracking-wide">Immutable Compliance Audit Trails</h3>
          </div>

          <div className="flex items-center gap-3">
            {/* Filter by Action */}
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-xs font-semibold dark:border-slate-800 focus:outline-none"
            >
              <option value="">All Operations</option>
              <option value="CREATE">CREATE</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
            </select>

            {/* Filter by Model */}
            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-xs font-semibold dark:border-slate-800 focus:outline-none"
            >
              <option value="">All Target Models</option>
              <option value="EmissionRecord">EmissionRecord</option>
              <option value="DataSource">DataSource</option>
              <option value="CustomUser">CustomUser</option>
            </select>
          </div>
        </div>
      </div>

      {/* Timeline Section */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950 overflow-hidden">
        
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-slate-400 italic">
            No audit logs matched selected parameters.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.map((log) => {
              const isExpanded = expandedLogId === log.id;
              return (
                <div key={log.id} className="p-5 hover:bg-slate-50/50 dark:hover:bg-slate-900/10">
                  <div className="flex items-start justify-between">
                    
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`rounded border px-2 py-0.5 text-[9px] font-black tracking-wider ${getActionColor(log.action_type)}`}>
                          {log.action_type}
                        </span>
                        <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                          {log.model_name}
                        </span>
                        <span className="text-[10px] text-slate-400 truncate max-w-28 font-mono bg-slate-50 dark:bg-slate-900 px-1 rounded">
                          ID: {log.target_id.slice(0, 8)}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-3.5 text-[11px] text-slate-400 font-semibold mt-1">
                        <span className="flex items-center gap-1">
                          <User className="h-3.5 w-3.5" />
                          By {log.user_detail?.username || 'System Engine'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Expand/Collapse logs diff details */}
                    {Object.keys(log.changes).length > 0 && (
                      <button
                        onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                        className="flex items-center gap-1 rounded bg-slate-50 border border-slate-200/50 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        {isExpanded ? (
                          <>
                            <span>Hide Changes</span>
                            <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            <span>View Changes ({Object.keys(log.changes).length})</span>
                            <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    )}

                  </div>

                  {/* Expanded JSON diff display */}
                  {isExpanded && (
                    <div className="mt-4 rounded-lg bg-slate-950 p-4 font-mono text-xs overflow-x-auto text-emerald-400 border border-slate-900">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-2">Fields Modification Details</p>
                      <div className="space-y-1">
                        {Object.entries(log.changes).map(([field, values]) => (
                          <div key={field} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <span className="text-slate-400 font-bold">{field}:</span>
                            <span className="text-red-400 truncate">
                              - {values[0] === null ? 'None' : String(values[0])}
                            </span>
                            <span className="text-emerald-400 truncate">
                              + {values[1] === null ? 'None' : String(values[1])}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}

      </div>

    </div>
  );
};

export default AuditHistory;
