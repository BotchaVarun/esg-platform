import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Database, Plus, Edit2, X, FileSpreadsheet, Sparkles, CheckCircle2 } from 'lucide-react';

interface DataSource {
  id: string;
  name: string;
  type: 'SAP' | 'UTILITY' | 'TRAVEL';
  config: any;
  active: boolean;
}

const Sources: React.FC = () => {
  const [sources, setSources] = useState<DataSource[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Modal toggle states
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // Wizard states
  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceType, setNewSourceType] = useState<'SAP' | 'UTILITY' | 'TRAVEL'>('SAP');
  
  // CSV Headers parser states
  const [sampleHeaders, setSampleHeaders] = useState<string[]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [wizardStep, setWizardStep] = useState(1); // 1: Info, 2: Upload, 3: Map
  const [modalError, setModalError] = useState('');

  const fetchSources = async () => {
    try {
      setLoading(true);
      const response = await api.get<DataSource[]>('/api/datasources/');
      setSources(response.data);
    } catch (err) {
      console.error('Failed to load datasources', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSources();
  }, []);

  const getSourceIcon = (type: string) => {
    switch (type) {
      case 'SAP':
        return <span className="bg-orange-50 text-orange-700 dark:bg-orange-950/20 dark:text-orange-400 border border-orange-200/20 font-bold px-2 py-0.5 rounded text-[10px]">SAP ERP</span>;
      case 'UTILITY':
        return <span className="bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 border border-blue-200/20 font-bold px-2 py-0.5 rounded text-[10px]">UTILITY</span>;
      case 'TRAVEL':
        return <span className="bg-purple-50 text-purple-700 dark:bg-purple-950/20 dark:text-purple-400 border border-purple-200/20 font-bold px-2 py-0.5 rounded text-[10px]">TRAVEL</span>;
      default:
        return <span className="bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-400 border border-slate-200/20 font-bold px-2 py-0.5 rounded text-[10px]">DB</span>;
    }
  };

  // Lists of fields requiring mapping by source type
  const getRequiredFields = (type: 'SAP' | 'UTILITY' | 'TRAVEL') => {
    switch (type) {
      case 'SAP':
        return [
          { key: 'quantity', label: 'Activity Quantity / Volume' },
          { key: 'unit', label: 'Unit (e.g. Gallons, Liters)' },
          { key: 'transaction_date', label: 'Transaction Date' },
          { key: 'plant_code', label: 'Plant Identifier Code' },
          { key: 'fuel_type', label: 'Fuel / Resource Category' },
          { key: 'procurement_category', label: 'Procurement Category' },
          { key: 'supplier', label: 'Supplier / Vendor Name' }
        ];
      case 'UTILITY':
        return [
          { key: 'consumption', label: 'Energy Consumed (Qty)' },
          { key: 'unit', label: 'Energy Unit (kWh / MWh)' },
          { key: 'billing_start', label: 'Billing Period Start Date' },
          { key: 'billing_end', label: 'Billing Period End Date' },
          { key: 'meter_id', label: 'Meter Serial Number' },
          { key: 'facility_name', label: 'Facility Location Name' },
          { key: 'location', label: 'Grid State / Region (CA / TX / NY)' }
        ];
      case 'TRAVEL':
        return [
          { key: 'distance', label: 'Travel Distance' },
          { key: 'unit', label: 'Distance Unit (Miles / km)' },
          { key: 'booking_date', label: 'Travel Booking Date' },
          { key: 'employee_id', label: 'Employee Identifier' },
          { key: 'trip_type', label: 'Trip Mode (flight / rail)' },
          { key: 'origin', label: 'Departure Airport Code (IATA)' },
          { key: 'destination', label: 'Arrival Airport Code (IATA)' },
          { key: 'travel_class', label: 'Cabin Class (economy / business)' }
        ];
    }
  };

  // Handles reading sample CSV file locally in browser to extract headers list
  const handleSampleFileLoad = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setModalError('');

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;
      
      // Parse first line
      const firstLine = text.split('\n')[0];
      const headers = firstLine.split(',').map(h => h.replace(/"/g, '').trim());
      
      if (headers.length <= 1) {
        // Fallback for JSON or single values
        try {
          const parsed = JSON.parse(text);
          const firstObj = Array.isArray(parsed) ? parsed[0] : parsed;
          if (firstObj) {
            setSampleHeaders(Object.keys(firstObj));
            setWizardStep(3);
            return;
          }
        } catch {
          // ignore JSON parse fallback error
        }
        setModalError('Could not parse column headers. Make sure it is a valid comma-separated file.');
        return;
      }
      
      setSampleHeaders(headers);
      setWizardStep(3); // proceed to mappings
    };
    reader.readAsText(file);
  };

  const handleCreateSourceSubmit = async () => {
    setModalError('');
    // Verify all required mappings have been mapped
    const required = getRequiredFields(newSourceType);
    const unmapped = required.filter(f => !mappings[f.key]);
    
    if (unmapped.length > 0) {
      setModalError(`Please map all fields: missing [${unmapped.map(m => m.label).join(', ')}]`);
      return;
    }

    try {
      await api.post('/api/datasources/', {
        name: newSourceName,
        type: newSourceType,
        config: {
          column_mapping: mappings
        }
      });

      // Clear states and refresh
      setIsModalOpen(false);
      setNewSourceName('');
      setNewSourceType('SAP');
      setSampleHeaders([]);
      setMappings({});
      setWizardStep(1);
      fetchSources();
    } catch (err: any) {
      setModalError(err.response?.data?.error || 'Failed to create Data Source.');
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Description header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 flex items-center justify-between">
        <div className="space-y-1">
          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">ERP & Database Integrations</h3>
          <p className="text-xs text-slate-400">Manage connections and customize column headers matching maps.</p>
        </div>
        <button 
          onClick={() => {
            setIsModalOpen(true);
            setWizardStep(1);
            setModalError('');
          }}
          className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-500 transition shadow-md shadow-brand-500/10"
        >
          <Plus className="h-4 w-4" />
          Add Data Source Wizard
        </button>
      </div>

      {loading ? (
        <div className="flex h-56 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
        </div>
      ) : sources.length === 0 ? (
        <div className="flex h-56 items-center justify-center text-slate-400 italic">
          No active data source endpoints configured.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {sources.map((source) => (
            <div 
              key={source.id} 
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="h-4.5 w-4.5 text-slate-400" />
                    <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{source.name}</h4>
                  </div>
                  {getSourceIcon(source.type)}
                </div>

                <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800 space-y-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Column Header Mappings</p>
                  
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-2">
                    {Object.entries(source.config?.column_mapping || {}).map(([stdKey, fileKey]: any) => (
                      <div key={stdKey} className="flex justify-between text-xs font-semibold leading-relaxed">
                        <span className="text-slate-400 capitalize">{stdKey.replace(/_/g, ' ')}</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 px-1.5 py-0.5 rounded text-[10px] truncate max-w-28">
                          {fileKey}
                        </span>
                      </div>
                    ))}
                  </div>

                </div>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800 flex justify-between items-center text-xs">
                <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                  Active
                </span>
                <button
                  onClick={() => alert('Editing source connection mappings configuration requires Admin permission.')}
                  className="text-brand-600 font-bold hover:underline dark:text-brand-400 flex items-center gap-1"
                >
                  <Edit2 className="h-3 w-3" />
                  Edit Mapping
                </button>
              </div>

            </div>
          ))}
        </div>
      )}

      {/* Visual Mapping wizard modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85vh]">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 dark:border-slate-800">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 text-sm">
                <Sparkles className="h-4 w-4 text-brand-600" />
                Data Source Config Configurator
              </h3>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Error banner */}
            {modalError && (
              <div className="my-3 rounded-lg bg-red-950/20 border border-red-500/20 p-3 text-xs font-semibold text-red-400">
                {modalError}
              </div>
            )}

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              
              {wizardStep === 1 && (
                // Step 1: Info input
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Data Source Name</label>
                    <input
                      type="text"
                      required
                      value={newSourceName}
                      onChange={(e) => setNewSourceName(e.target.value)}
                      placeholder="e.g. Dallas Electricity Bill Portal"
                      className="mt-1 block w-full rounded-lg border border-slate-200 bg-transparent px-3.5 py-2.5 text-sm dark:border-slate-800 focus:outline-none focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Source Category</label>
                    <select
                      value={newSourceType}
                      onChange={(e) => setNewSourceType(e.target.value as any)}
                      className="mt-1 block w-full rounded-lg border border-slate-200 bg-transparent px-3.5 py-2.5 text-sm dark:border-slate-800 focus:outline-none focus:border-brand-500"
                    >
                      <option value="SAP">SAP Fuel & Procurement (Scope 1 / 3)</option>
                      <option value="UTILITY">Utility Grid Electricity (Scope 2)</option>
                      <option value="TRAVEL">Corporate Travel APIs (Scope 3)</option>
                    </select>
                  </div>
                  <button
                    onClick={() => {
                      if (!newSourceName.trim()) {
                        setModalError('DataSource name is required.');
                        return;
                      }
                      setWizardStep(2);
                    }}
                    className="w-full rounded-lg bg-brand-600 py-2.5 text-xs font-bold text-white hover:bg-brand-500"
                  >
                    Next: Upload Sample File
                  </button>
                </div>
              )}

              {wizardStep === 2 && (
                // Step 2: Upload sample CSV
                <div className="space-y-5 text-center">
                  <div className="rounded-xl border-2 border-dashed border-slate-200 p-8 dark:border-slate-800">
                    <FileSpreadsheet className="h-10 w-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Upload a sample export file</p>
                    <p className="text-[10px] text-slate-400 mt-1">We will parse the headers automatically to let you map them.</p>
                    
                    <input
                      type="file"
                      id="wizard-file"
                      onChange={handleSampleFileLoad}
                      accept=".csv,.json"
                      className="hidden"
                    />
                    <label 
                      htmlFor="wizard-file"
                      className="mt-4 inline-block rounded-lg border border-brand-600 text-brand-600 hover:bg-brand-50/10 px-4 py-2 text-xs font-bold cursor-pointer transition dark:border-brand-400 dark:text-brand-400"
                    >
                      Select File
                    </label>
                  </div>
                  <button
                    onClick={() => setWizardStep(1)}
                    className="w-full text-xs font-bold text-slate-500 hover:underline"
                  >
                    Back to previous step
                  </button>
                </div>
              )}

              {wizardStep === 3 && (
                // Step 3: Column Mapping selectors
                <div className="space-y-4">
                  <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900 flex items-center gap-2">
                    <CheckCircle2 className="h-4.5 w-4.5 text-brand-600" />
                    <span>Parsed {sampleHeaders.length} headers. Map them below:</span>
                  </div>

                  <div className="space-y-3.5 max-h-[45vh] overflow-y-auto pr-1">
                    {getRequiredFields(newSourceType).map((field) => (
                      <div key={field.key} className="flex flex-col gap-1.5">
                        <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 capitalize">
                          {field.label}
                        </label>
                        <select
                          required
                          value={mappings[field.key] || ''}
                          onChange={(e) => setMappings({ ...mappings, [field.key]: e.target.value })}
                          className="block w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-xs dark:border-slate-800 focus:outline-none focus:border-brand-500"
                        >
                          <option value="" className="text-slate-400">Map to Column...</option>
                          {sampleHeaders.map((header) => (
                            <option key={header} value={header} className="dark:bg-slate-950 dark:text-white">
                              {header}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => setWizardStep(2)}
                      className="flex-1 rounded-lg border border-slate-200 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                    >
                      Back
                    </button>
                    <button
                      onClick={handleCreateSourceSubmit}
                      className="flex-1 rounded-lg bg-brand-600 py-2.5 text-xs font-bold text-white hover:bg-brand-500"
                    >
                      Save Configuration
                    </button>
                  </div>
                </div>
              )}

            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default Sources;
