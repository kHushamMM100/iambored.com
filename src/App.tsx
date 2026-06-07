import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MapPin, Clock, Thermometer, Sparkles, Loader2, Users, Flame, Plus, RefreshCw, Send, Check } from 'lucide-react';
import type { Recommendation, Vibe, Companions, RecommendationResponse, HiddenGem } from './types';

const vibes: Vibe[] = ['Chill', 'Adrenaline', 'Party', 'Weird/Random', 'Foodie'];
const companionOptions: Companions[] = ['Solo', 'Friends', 'Date', 'Family'];

export default function App() {
  const [activeTab, setActiveTab] = useState<'find' | 'gems'>('find');
  
  const [selectedVibe, setSelectedVibe] = useState<Vibe | null>(null);
  const [selectedCompanions, setSelectedCompanions] = useState<Companions | null>(null);
  const [constraints, setConstraints] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<RecommendationResponse | null>(null);
  const [error, setError] = useState('');

  // Hidden Gems state
  const [hiddenGems, setHiddenGems] = useState<HiddenGem[]>([]);
  const [gemsLoading, setGemsLoading] = useState(false);
  const [gemForm, setGemForm] = useState({ location: '', description: '', activities: '' });
  const [gemStatus, setGemStatus] = useState<{ type: 'success' | 'error', msg: string } | null>(null);

  const [activeRecForSteps, setActiveRecForSteps] = useState<Recommendation | null>(null);
  const [loadingSteps, setLoadingSteps] = useState<string | null>(null);
  
  const [issueQuery, setIssueQuery] = useState('');
  const [loadingIssue, setLoadingIssue] = useState(false);

  const submitIssue = async () => {
    if(!issueQuery.trim() || !activeRecForSteps) return;
    setLoadingIssue(true);
    try {
      const res = await fetch('/api/troubleshoot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeRecForSteps.title,
          location: activeRecForSteps.location,
          description: activeRecForSteps.description,
          issue: issueQuery
        })
      });
      const data = await res.json();
      
      const updatedRec = {
        ...activeRecForSteps,
        stepsData: {
          ...activeRecForSteps.stepsData!,
          troubleshootingQueries: [
            ...(activeRecForSteps.stepsData?.troubleshootingQueries || []),
            { issue: issueQuery, answer: data.answer }
          ]
        }
      };
      
      setActiveRecForSteps(updatedRec);
      
      setResults(prev => prev ? {
        ...prev,
        recommendations: prev.recommendations.map(r => r.title === updatedRec.title ? updatedRec : r)
      } : prev);
      
      setIssueQuery('');
    } catch(e) {
      console.error(e);
    } finally {
      setLoadingIssue(false);
    }
  };

  const fetchSteps = async (rec: Recommendation) => {
    setActiveRecForSteps(rec);
    if (rec.stepsData) {
      return;
    }

    setLoadingSteps(rec.title);
    try {
      const res = await fetch('/api/steps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: rec.title, location: rec.location, description: rec.description })
      });
      const data = await res.json();
      
      const newStepsData = { steps: data.steps || [], troubleshootingQueries: [] };
      
      setResults(prev => prev ? {
        ...prev,
        recommendations: prev.recommendations.map(r => r.title === rec.title ? { ...r, stepsData: newStepsData } : r)
      } : prev);
      
      setActiveRecForSteps({ ...rec, stepsData: newStepsData });
    } catch (e) {
      console.error('Failed to load steps', e);
    } finally {
      setLoadingSteps(null);
    }
  };
  
  const handleApproveGem = async (id: string, approve: boolean) => {
    try {
      if (approve) {
        await fetch(`/api/hidden-gems/${id}/approve`, { method: 'PATCH' });
        setHiddenGems(prev => prev.map(g => g.id === id ? { ...g, approved: true } : g));
      } else {
        await fetch(`/api/hidden-gems/${id}`, { method: 'DELETE' });
        setHiddenGems(prev => prev.filter(g => g.id !== id));
      }
    } catch (e) {
      console.error('Action failed', e);
    }
  };

  useEffect(() => {
    if (activeTab === 'gems' && hiddenGems.length === 0) {
      fetchHiddenGems();
    }
  }, [activeTab]);

  const fetchHiddenGems = async () => {
    setGemsLoading(true);
    try {
      const res = await fetch('/api/hidden-gems');
      const data = await res.json();
      setHiddenGems(data);
    } catch (e) {
      console.error('Failed to load hidden gems', e);
    } finally {
      setGemsLoading(false);
    }
  };

  const fetchSpots = async (isLoadMore = false) => {
    if (!selectedVibe || !selectedCompanions) {
      setError('Select both a vibe and who you are with first!');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const excludeList = isLoadMore && results ? results.recommendations.map(r => r.title) : [];
      const res = await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vibe: selectedVibe, companions: selectedCompanions, constraints, excludeList })
      });

      if (!res.ok) {
        throw new Error('Failed to find spots. Make sure the API key is configured!');
      }

      const data: RecommendationResponse = await res.json();
      if (isLoadMore && results) {
        setResults({
          ...data,
          recommendations: [...results.recommendations, ...data.recommendations]
        });
      } else {
        setResults(data);
      }
    } catch (e: any) {
      setError(e.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const submitHiddenGem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gemForm.location || !gemForm.description || !gemForm.activities) {
      setGemStatus({ type: 'error', msg: 'Fill out all fields.' });
      return;
    }
    
    setGemStatus(null);
    setGemsLoading(true);
    try {
      const res = await fetch('/api/hidden-gems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(gemForm)
      });
      const data = await res.json();
      
      if (data.success) {
        setGemStatus({ type: 'success', msg: 'Gem saved! Approve it below.' });
        setHiddenGems(prev => [data.gem, ...prev]);
        setGemForm({ location: '', description: '', activities: '' });
      } else {
        setGemStatus({ type: 'error', msg: data.error || 'Gem rejected.' });
      }
    } catch (e: any) {
      setGemStatus({ type: 'error', msg: 'Something went wrong submitting.' });
    } finally {
      setGemsLoading(false);
    }
  };

  const colors = ['bg-emerald-400', 'bg-cyan-400', 'bg-purple-400', 'bg-amber-400', 'bg-rose-400'];

  return (
    <div className="min-h-screen bg-yellow-50 text-stone-900 font-sans selection:bg-rose-500/30 selection:text-stone-900">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-12 md:py-16 flex flex-col gap-8 flex-1">
        
        {/* Header */}
        <header className="bg-rose-500 p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b-4 border-t-4 md:border-4 border-stone-900 md:shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            <motion.div 
              initial={{ rotate: -15, scale: 0.8 }}
              animate={{ rotate: -3, scale: 1 }}
              className="bg-white border-4 border-stone-900 p-2 md:p-3 w-fit shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
            >
               <span className="font-black text-2xl md:text-3xl lg:text-4xl uppercase tracking-tighter italic whitespace-nowrap">I AM BORED.COM</span>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border-2 border-stone-900 text-sm font-bold text-stone-900 w-fit"
            >
              <MapPin className="w-4 h-4 text-rose-500" />
              SURAT, GJ
            </motion.div>
          </div>
          <div className="max-w-xs">
            <p className="text-base md:text-lg font-bold leading-tight text-white drop-shadow-[2px_2px_0px_rgba(0,0,0,1)] uppercase">
              Finding the best spots right now, tailored to the weather & your limits.
            </p>
          </div>
        </header>

        {/* Tab Navigation */}
        <div className="flex gap-4">
          <button 
            onClick={() => setActiveTab('find')}
            className={`flex-1 py-4 font-black uppercase border-4 border-stone-900 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-transform hover:-translate-y-1 ${activeTab === 'find' ? 'bg-cyan-300' : 'bg-white'}`}
          >
            Find Spots
          </button>
          <button 
            onClick={() => setActiveTab('gems')}
            className={`flex-1 py-4 font-black uppercase border-4 border-stone-900 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-transform hover:-translate-y-1 ${activeTab === 'gems' ? 'bg-purple-400 text-white' : 'bg-white text-stone-900'}`}
          >
            Hidden Gems
          </button>
        </div>

        {activeTab === 'find' && (
          <AnimatePresence mode="wait">
            {!results && !loading ? (
              <motion.div 
                key="form"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, y: -20 }}
                className="space-y-10"
              >
                {/* Selections */}
                <div className="space-y-8 mt-4">
                  <div className="bg-white border-4 border-stone-900 p-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] flex flex-col gap-4">
                    <h2 className="text-2xl font-black uppercase mb-2 flex items-center gap-2">
                      <Users className="w-6 h-6" fill="currentColor" />
                      Who's rolling with you?
                    </h2>
                    <div className="flex flex-wrap gap-4">
                      {companionOptions.map((comp) => (
                        <button
                          key={comp}
                          onClick={() => setSelectedCompanions(comp)}
                          className={`px-6 py-3 border-2 border-stone-900 font-black uppercase transition-all shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none ${
                            selectedCompanions === comp
                              ? 'bg-cyan-300 translate-y-1 shadow-none'
                              : 'bg-white hover:bg-yellow-50'
                          }`}
                        >
                          {comp}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border-4 border-stone-900 p-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] flex flex-col gap-4">
                    <h2 className="text-2xl font-black uppercase mb-2 flex items-center gap-2">
                      <Flame className="w-6 h-6 text-rose-500" fill="currentColor" />
                      What's the mood?
                    </h2>
                    <div className="flex flex-wrap gap-4">
                      {vibes.map((v) => (
                        <button
                          key={v}
                          onClick={() => setSelectedVibe(v)}
                          className={`px-6 py-3 border-2 border-stone-900 font-black uppercase transition-all shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none ${
                            selectedVibe === v
                              ? 'bg-amber-300 translate-y-1 shadow-none'
                              : 'bg-white hover:bg-yellow-50'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border-4 border-stone-900 p-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] flex flex-col gap-4">
                    <h2 className="text-2xl font-black uppercase mb-2 flex items-center gap-2">
                      <Clock className="w-6 h-6 text-blue-500" fill="currentColor" />
                      Any Limits / Constraints?
                    </h2>
                    <p className="text-sm font-bold opacity-80 uppercase leading-tight mb-2">
                      Age, budget, curfew, transport? e.g. "I'm 16, it's 3AM, I have no car."
                    </p>
                    <textarea 
                      value={constraints}
                      onChange={(e) => setConstraints(e.target.value)}
                      placeholder="e.g. I have 500 rupees and a scooter"
                      className="w-full bg-yellow-50 border-4 border-stone-900 p-4 font-bold uppercase min-h-[100px] outline-none focus:bg-amber-100 transition-colors"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-4 bg-red-200 border-4 border-stone-900 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-stone-900 font-bold uppercase mt-6">
                    {error}
                  </div>
                )}

                <button
                  onClick={() => fetchSpots(false)}
                  className="w-full md:w-auto px-10 py-5 bg-rose-500 text-white border-4 border-stone-900 font-black uppercase tracking-widest text-xl shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all flex items-center justify-center gap-3 mt-8"
                >
                  Find the Spots
                  <Sparkles className="w-6 h-6" fill="currentColor" />
                </button>
              </motion.div>
            ) : loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="py-24 flex flex-col items-center justify-center text-center space-y-6"
              >
                <div className="bg-white border-4 border-stone-900 p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] w-full max-w-sm mx-auto">
                  <Loader2 className="w-16 h-16 text-rose-500 animate-spin mx-auto mb-6" />
                  <p className="text-2xl font-black uppercase text-stone-900 mb-2">Analyzing...</p>
                  <p className="text-sm font-bold opacity-80 uppercase">Evaluating constraints & traffic.</p>
                </div>
              </motion.div>
            ) : activeRecForSteps ? (
              <motion.div
                key="detail"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="space-y-8"
              >
                <div className="flex justify-between items-center bg-stone-900 text-white p-4 border-4 border-stone-900">
                  <button
                    onClick={() => setActiveRecForSteps(null)}
                    className="font-black uppercase hover:opacity-75 transition-opacity"
                  >
                    ← Back to Spots
                  </button>
                </div>

                <div className="bg-amber-300 border-4 border-stone-900 p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
                  <span className="inline-block px-3 py-1 bg-stone-900 text-white text-xs font-black uppercase mb-4 border-2 border-stone-900">
                    {activeRecForSteps.category}
                  </span>
                  <h2 className="text-4xl md:text-5xl font-black uppercase italic leading-none mb-6">
                    {activeRecForSteps.title}
                  </h2>
                  <div className="flex flex-wrap gap-4 mb-6">
                    <p className="bg-white border-2 border-stone-900 px-3 py-2 font-black text-sm uppercase flex items-center gap-2">
                       <MapPin className="w-4 h-4" /> {activeRecForSteps.location}
                    </p>
                    <p className="bg-white border-2 border-stone-900 px-3 py-2 font-black text-sm uppercase flex items-center gap-2">
                       <Clock className="w-4 h-4" /> {activeRecForSteps.timeAppropriate}
                    </p>
                  </div>
                  <p className="text-xl font-bold opacity-90 border-t-4 border-stone-900 pt-6">
                    {activeRecForSteps.description}
                  </p>
                </div>

                {loadingSteps === activeRecForSteps.title ? (
                  <div className="bg-white border-4 border-stone-900 p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] flex items-center justify-center gap-4">
                    <Loader2 className="w-8 h-8 animate-spin text-rose-500" />
                    <span className="text-xl font-black uppercase">Plotting the course...</span>
                  </div>
                ) : activeRecForSteps.stepsData ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    <div className="md:col-span-2 space-y-6">
                      <h3 className="text-3xl font-black uppercase mb-4">The Playbook</h3>
                      {activeRecForSteps.stepsData.steps.map((step, idx) => (
                        <div key={idx} className="bg-white border-4 border-stone-900 p-6 flex gap-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                          <span className="bg-rose-500 text-white text-3xl font-black border-4 border-stone-900 w-16 h-16 flex items-center justify-center shrink-0 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] -rotate-3">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-lg">{step}</span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-6">
                      <div className="bg-stone-900 text-white border-4 border-stone-900 p-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                        <h3 className="text-xl font-black uppercase text-rose-400 mb-4 tracking-wider flex items-center gap-2">
                          <Flame className="w-5 h-5" /> Backup Plan / Issues
                        </h3>
                        
                        {(activeRecForSteps.stepsData.troubleshootingQueries?.length ?? 0) > 0 && (
                          <div className="space-y-4 mb-4">
                             {activeRecForSteps.stepsData.troubleshootingQueries?.map((q, i) => (
                               <div key={i} className="mb-4">
                                 <p className="font-bold text-cyan-300 text-sm mb-1 uppercase">Q: {q.issue}</p>
                                 <p className="font-bold text-sm leading-relaxed opacity-90">{q.answer}</p>
                               </div>
                             ))}
                          </div>
                        )}

                        <div className="flex flex-col gap-2 pt-4 border-t border-stone-800">
                          <p className="text-xs font-bold uppercase opacity-80 mb-1">Got a problem? (No ride, no gear?)</p>
                          <textarea
                            value={issueQuery}
                            onChange={(e) => setIssueQuery(e.target.value)}
                            placeholder="e.g. I don't have a car..."
                            className="bg-stone-800 text-white border-2 border-stone-700 p-3 font-bold text-sm outline-none focus:border-cyan-300 resize-none h-20"
                          />
                          <button
                            onClick={submitIssue}
                            disabled={loadingIssue || !issueQuery.trim()}
                            className="bg-cyan-300 text-stone-900 font-black uppercase py-2 px-4 border-2 border-cyan-300 hover:bg-cyan-400 transition-colors mt-2 disabled:opacity-50"
                          >
                            {loadingIssue ? 'Asking...' : 'Get Backup Plan'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </motion.div>
            ) : results ? (
              <motion.div
                key="results"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-10"
              >
                {/* Context Bar */}
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2 bg-amber-300 border-2 border-stone-900 px-4 py-2 font-black text-sm uppercase shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
                    <Clock className="w-4 h-4" />
                    <span>{results.time}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-cyan-300 border-2 border-stone-900 px-4 py-2 font-black text-sm uppercase shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
                    <Thermometer className="w-4 h-4" />
                    <span>{results.weather}</span>
                  </div>
                </div>

                {/* Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {results.recommendations.map((rec, i) => {
                    const bgClass = colors[i % colors.length];
                    
                    return (
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.1 }}
                        key={rec.title + i}
                        className={`${bgClass} border-4 border-stone-900 p-6 flex flex-col h-full shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] group ${i === 0 ? 'lg:col-span-12 relative' : 'lg:col-span-6'}`}
                      >
                        {i === 0 && (
                           <div className="absolute -top-4 -right-4 bg-rose-500 border-2 border-stone-900 px-4 py-1 text-white font-black rotate-12 uppercase text-sm shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] z-10 w-max">TOP PICK</div>
                        )}
                        
                        <div className="mb-4">
                          <span className="inline-block px-3 py-1 bg-stone-900 text-white text-[10px] font-black uppercase mb-4 border-2 border-stone-900">
                            {rec.category}
                          </span>
                          
                          <div className="flex justify-between items-start gap-4">
                            <h3 className={`font-black uppercase mb-4 leading-none ${i === 0 ? 'text-4xl md:text-5xl italic' : 'text-3xl'}`}>
                              {rec.title}
                            </h3>
                          </div>
                          
                          <p className="bg-white border-2 border-stone-900 px-3 py-2 font-black text-xs uppercase flex items-center gap-2 w-fit">
                            <MapPin className="w-4 h-4 shrink-0" />
                            <span className="">{rec.location}</span>
                          </p>
                        </div>
                        
                        <p className={`font-bold opacity-90 flex-grow ${i === 0 ? 'text-xl' : 'text-base'}`}>
                          {rec.description}
                        </p>

                        <div className="mt-6 flex flex-col gap-4">
                          <button
                            onClick={() => fetchSteps(rec)}
                            className="bg-stone-900 text-white font-black uppercase border-4 border-stone-900 px-4 py-3 shadow-[4px_4px_0px_0px_rgba(255,255,255,1)] hover:translate-y-1 hover:shadow-none transition-all flex items-center justify-between"
                          >
                            <span>How to pull this off</span>
                            <Sparkles className="w-5 h-5" />
                          </button>
                        </div>

                        <div className="mt-8 pt-4 border-t-4 border-stone-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <p className="text-xs font-black uppercase bg-white border-2 border-stone-900 px-3 py-2 w-fit">
                            <Clock className="w-3 h-3 inline-block mr-1 mb-0.5" />
                            {rec.timeAppropriate}
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                <div className="pt-8 flex flex-col sm:flex-row justify-center gap-4">
                 <button
                    onClick={() => fetchSpots(true)}
                    className="px-8 py-4 bg-amber-400 text-stone-900 font-black uppercase border-4 border-stone-900 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-5 h-5" /> Load More Spots
                  </button>
                 <button
                    onClick={() => setResults(null)}
                    className="px-8 py-4 bg-white text-stone-900 font-black uppercase border-4 border-stone-900 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all flex items-center justify-center gap-2"
                  >
                    Start Over
                  </button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        )}

        {activeTab === 'gems' && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-12"
          >
            {/* Submit Form */}
            <div className="bg-emerald-400 border-4 border-stone-900 p-6 md:p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] relative">
              <div className="absolute -top-4 -left-4 bg-stone-900 border-2 border-stone-900 px-4 py-1 text-white font-black -rotate-6 uppercase text-sm shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">CONTRIBUTE</div>
              <h2 className="text-3xl font-black uppercase italic mt-2 mb-2">Drop a Hidden Gem</h2>
              <p className="font-bold opacity-90 mb-6">Know a quiet park, a rooftop, or a weird alley for games? Share it! AI will screen out illegal stuff before posting.</p>
              
              <form onSubmit={submitHiddenGem} className="flex flex-col gap-4">
                <input 
                  type="text" 
                  placeholder="LOCATION (e.g. Suvali backroads)" 
                  value={gemForm.location}
                  onChange={e => setGemForm({...gemForm, location: e.target.value})}
                  className="w-full bg-white border-4 border-stone-900 p-4 font-bold uppercase focus:bg-yellow-50 outline-none"
                />
                <textarea 
                  placeholder="DESCRIPTION (What makes it special?)" 
                  value={gemForm.description}
                  onChange={e => setGemForm({...gemForm, description: e.target.value})}
                  className="w-full bg-white border-4 border-stone-900 p-4 font-bold uppercase min-h-[80px] focus:bg-yellow-50 outline-none"
                />
                <input 
                  type="text" 
                  placeholder="ACTIVITIES (e.g. Stargazing, Trashbag sliding)" 
                  value={gemForm.activities}
                  onChange={e => setGemForm({...gemForm, activities: e.target.value})}
                  className="w-full bg-white border-4 border-stone-900 p-4 font-bold uppercase focus:bg-yellow-50 outline-none"
                />
                
                {gemStatus && (
                  <div className={`p-4 border-4 border-stone-900 font-bold uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] ${gemStatus.type === 'error' ? 'bg-red-400 text-stone-900' : 'bg-cyan-300 text-stone-900'}`}>
                    {gemStatus.msg}
                  </div>
                )}
                
                <button
                  type="submit"
                  disabled={gemsLoading}
                  className="w-full md:w-auto self-start mt-2 px-8 py-4 bg-stone-900 text-white font-black uppercase border-4 border-stone-900 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  <Send className="w-5 h-5" /> {gemsLoading ? 'Screening...' : 'Submit Gem'}
                </button>
              </form>
            </div>

            {/* Gems List */}
            <div>
              <h3 className="text-3xl font-black uppercase mb-8 flex items-center gap-3 border-b-4 border-stone-900 pb-4">
                <MapPin className="w-8 h-8 text-rose-500" />
                Community Vault
              </h3>
              
              {hiddenGems.length === 0 && !gemsLoading && (
                <p className="font-bold opacity-60 uppercase text-lg">No gems approved yet. Be the first!</p>
              )}
              
              {gemsLoading && hiddenGems.length === 0 && (
                <Loader2 className="w-10 h-10 animate-spin text-stone-600" />
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {hiddenGems.map((gem, i) => (
                  <div key={gem.id} className={`${colors[i % colors.length]} border-4 border-stone-900 p-6 flex flex-col shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] group`}>
                    <div className="flex justify-between items-start mb-4">
                      <h4 className="text-2xl font-black uppercase italic leading-none max-w-[80%]">{gem.location}</h4>
                      {gem.approved ? (
                        <span className="bg-white border-2 border-stone-900 p-2 transform rotate-3">💎</span>
                      ) : (
                        <span className="bg-rose-500 text-white border-2 border-stone-900 px-2 py-1 transform -rotate-3 font-black text-xs uppercase">Pending</span>
                      )}
                    </div>
                    <p className="font-bold mb-6 flex-grow">{gem.description}</p>
                    <div className="bg-white border-2 border-stone-900 p-3 mb-4">
                      <p className="text-[10px] font-black uppercase text-stone-500 mb-1">Recommended specific activities</p>
                      <p className="font-bold text-sm uppercase">{gem.activities}</p>
                    </div>
                    
                    {!gem.approved && (
                      <div className="flex gap-2 mt-auto">
                        <button 
                          onClick={() => handleApproveGem(gem.id, true)}
                          className="flex-1 bg-white border-2 border-stone-900 py-2 font-black uppercase text-sm shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all flex items-center justify-center gap-1"
                        >
                          <Check className="w-4 h-4 text-emerald-500" /> Approve
                        </button>
                        <button 
                          onClick={() => handleApproveGem(gem.id, false)}
                          className="flex-1 bg-stone-900 text-white border-2 border-stone-900 py-2 font-black uppercase text-sm shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

      </div>
    </div>
  );
}
