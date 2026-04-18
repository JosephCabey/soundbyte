import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronRight, Bug, Clock, FileText, Image, BookOpen, Package } from 'lucide-react';
import { base44 } from '@/api/base44Client';

const STATUS_COLORS = {
  idle: 'bg-gray-200 text-gray-600',
  fetching_sources: 'bg-blue-100 text-blue-700',
  sources_ready: 'bg-blue-200 text-blue-800',
  generating_script: 'bg-yellow-100 text-yellow-700',
  script_ready: 'bg-green-100 text-green-700',
  generating_art: 'bg-purple-100 text-purple-700',
  art_ready: 'bg-green-200 text-green-800',
  failed: 'bg-red-100 text-red-700',
};

const STATUS_TIMELINE = [
  'idle',
  'fetching_sources',
  'sources_ready',
  'generating_script',
  'script_ready',
  'generating_art',
  'art_ready',
];

function Section({ icon: Icon, title, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-3 py-2.5 bg-gray-50 hover:bg-gray-100 text-left transition-colors"
      >
        <Icon className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
        <span className="text-xs font-semibold text-gray-700 flex-1">{title}</span>
        {open ? <ChevronDown className="w-3.5 h-3.5 text-gray-400" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-400" />}
      </button>
      {open && (
        <div className="p-3 bg-white border-t border-gray-100">
          {children}
        </div>
      )}
    </div>
  );
}

function CodeBlock({ text }) {
  if (!text) return <p className="text-xs text-gray-400 italic">Not available</p>;
  return (
    <pre className="text-xs text-gray-700 bg-gray-50 rounded p-2 whitespace-pre-wrap break-words font-mono max-h-64 overflow-y-auto border border-gray-200">
      {text}
    </pre>
  );
}

export default function GenerationDebugDrawer({ jobId, user }) {
  const [open, setOpen] = useState(false);
  const [job, setJob] = useState(null);
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(false);

  // Only admins / founders can see this
  const isAdmin = user?.role === 'admin';
  if (!isAdmin) return null;

  const loadDebugData = async () => {
    if (!jobId || loading) return;
    setLoading(true);
    try {
      const [jobData, sourcesData] = await Promise.all([
        base44.entities.TopicByteJob.get(jobId),
        base44.entities.TopicSource.filter({ job_id: jobId }),
      ]);
      setJob(jobData);
      setSources(sourcesData || []);
    } catch (e) {
      console.error('Debug drawer load error:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && jobId) loadDebugData();
  }, [open, jobId]);

  const currentStatusIdx = STATUS_TIMELINE.indexOf(job?.status);

  return (
    <div className="border border-amber-200 rounded-xl overflow-hidden bg-amber-50/50">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-4 py-3 hover:bg-amber-50 transition-colors text-left"
      >
        <Bug className="w-4 h-4 text-amber-600" />
        <span className="text-sm font-semibold text-amber-800 flex-1">Generation Debug</span>
        <span className="text-xs text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full mr-2">Admin only</span>
        {open ? <ChevronDown className="w-4 h-4 text-amber-500" /> : <ChevronRight className="w-4 h-4 text-amber-500" />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-amber-200">
          {loading ? (
            <p className="text-xs text-gray-500 py-4 text-center">Loading debug data…</p>
          ) : !job ? (
            <p className="text-xs text-gray-400 py-4 text-center italic">No job data yet</p>
          ) : (
            <>
              {/* Job meta */}
              <div className="pt-3 flex flex-wrap gap-2 text-xs">
                <span className="font-mono text-gray-400">job: {job.id}</span>
                <span className={`px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[job.status] || 'bg-gray-100 text-gray-600'}`}>
                  {job.status}
                </span>
                {job.error_message && (
                  <span className="text-red-600 font-medium">Error: {job.error_message}</span>
                )}
              </div>

              {/* Status timeline */}
              <Section icon={Clock} title="Status Timeline" defaultOpen={true}>
                <div className="flex items-center gap-1 flex-wrap">
                  {STATUS_TIMELINE.map((s, idx) => {
                    const isPast = idx < currentStatusIdx;
                    const isCurrent = idx === currentStatusIdx;
                    const isFailed = job.status === 'failed' && idx === currentStatusIdx;
                    return (
                      <React.Fragment key={s}>
                        <div className={`px-2 py-1 rounded text-[10px] font-medium ${
                          isFailed ? 'bg-red-100 text-red-700 ring-1 ring-red-400' :
                          isCurrent ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-400' :
                          isPast ? 'bg-green-100 text-green-700' :
                          'bg-gray-100 text-gray-400'
                        }`}>
                          {s.replace(/_/g, ' ')}
                        </div>
                        {idx < STATUS_TIMELINE.length - 1 && (
                          <span className={`text-[10px] ${isPast ? 'text-green-400' : 'text-gray-300'}`}>→</span>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[10px] text-gray-500">
                  <div><span className="font-medium">Topic:</span> {job.topic}</div>
                  <div><span className="font-medium">Duration:</span> {job.selected_duration}</div>
                  <div><span className="font-medium">Word limit:</span> {job.word_limit}</div>
                  <div><span className="font-medium">Recency:</span> {job.recency}</div>
                  <div><span className="font-medium">Sources req:</span> {job.source_count}</div>
                  <div><span className="font-medium">Citations:</span> {job.include_citations ? 'yes' : 'no'}</div>
                </div>
              </Section>

              {/* Source pack */}
              <Section icon={Package} title={`Source Pack (${sources.length} fetched, ${sources.filter(s => s.is_selected !== false).length} selected)`}>
                {sources.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No sources stored</p>
                ) : (
                  <div className="space-y-2">
                    {sources.map((s, i) => (
                      <div key={i} className={`text-xs p-2 rounded border ${s.is_selected !== false ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-gray-50 opacity-60'}`}>
                        <div className="flex items-center gap-1 mb-0.5">
                          <span className={`w-4 h-4 rounded-full text-[9px] flex items-center justify-center font-bold ${s.is_selected !== false ? 'bg-green-500 text-white' : 'bg-gray-300 text-gray-600'}`}>
                            {s.is_selected !== false ? '✓' : '–'}
                          </span>
                          <span className="font-medium text-gray-800 line-clamp-1">{s.title}</span>
                        </div>
                        <div className="text-gray-500 ml-5">
                          {s.publisher} · <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">{s.url?.slice(0, 60)}…</a>
                        </div>
                        {s.snippet && <p className="text-gray-500 ml-5 mt-1 line-clamp-2 italic">"{s.snippet}"</p>}
                      </div>
                    ))}
                  </div>
                )}
              </Section>

              {/* Script prompt */}
              <Section icon={FileText} title="Script Prompt (sent to LLM)">
                <CodeBlock text={job.debug_script_prompt} />
              </Section>

              {/* Artwork prompt */}
              <Section icon={Image} title="Artwork Prompt (sent to image gen)">
                <CodeBlock text={job.debug_art_prompt} />
              </Section>

              {/* Raw citations */}
              <Section icon={BookOpen} title="Raw Citations">
                {job.script_citations ? (
                  <CodeBlock text={JSON.stringify(JSON.parse(job.script_citations), null, 2)} />
                ) : (
                  <p className="text-xs text-gray-400 italic">No citations stored</p>
                )}
                {job.citations_line && (
                  <p className="text-xs text-gray-600 mt-2 bg-gray-50 px-2 py-1 rounded border">
                    <span className="font-medium">Caption line:</span> {job.citations_line}
                  </p>
                )}
              </Section>

              <button
                onClick={loadDebugData}
                className="text-xs text-amber-700 hover:underline mt-1"
              >
                ↻ Refresh
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}