import React from 'react';
import { motion } from 'framer-motion';
import { X, Image, Sparkles, Sliders, RotateCcw, Mic } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';

export default function CoverArtPanel({
  coverUrl, setCoverUrl,
  coverMode, setCoverMode,
  coverStyle, setCoverStyle,
  coverMood, setCoverMood,
  coverTheme, setCoverTheme,
  coverVariations, setCoverVariations,
  isGeneratingCover,
  selectedVariationIndex, setSelectedVariationIndex,
  showPromptEditor, setShowPromptEditor,
  customPrompt, setCustomPrompt,
  isListening, listeningMode,
  toggleSpeechToText,
  generateCoverArt,
  handleCoverUpload,
}) {
  return (
    <div className="px-4 pb-4 space-y-4 bg-gray-50">
      {/* Mode Toggle */}
      <div className="flex gap-2">
        <button onClick={() => setCoverMode('auto')} className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${coverMode === 'auto' ? 'bg-[#2FB6B2] text-white' : 'bg-white text-gray-700 hover:bg-gray-100'}`}>
          <Sparkles className="w-3 h-3 inline mr-1" />Auto-Generate
        </button>
        <button onClick={() => setCoverMode('upload')} className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${coverMode === 'upload' ? 'bg-[#2FB6B2] text-white' : 'bg-white text-gray-700 hover:bg-gray-100'}`}>
          <Image className="w-3 h-3 inline mr-1" />Upload
        </button>
      </div>

      {coverMode === 'auto' && (
        <>
          {coverUrl && (
            <div className="relative rounded-xl overflow-hidden max-w-48 mx-auto">
              <img src={coverUrl} alt="Cover" className="w-full aspect-square object-cover" />
              <button onClick={() => { setCoverUrl(null); setCoverVariations([]); }} className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 rounded-full transition-colors">
                <X className="w-3 h-3 text-white" />
              </button>
            </div>
          )}

          {coverVariations.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-700">Choose a variation:</label>
              <div className="grid grid-cols-3 gap-2 max-w-72 mx-auto">
                {coverVariations.map((url, idx) => (
                  <button key={idx} onClick={() => { setSelectedVariationIndex(idx); setCoverUrl(url); }}
                    className={`relative aspect-square rounded-lg overflow-hidden transition-all ${selectedVariationIndex === idx ? 'ring-2 ring-[#2FB6B2] ring-offset-2' : 'ring-1 ring-gray-200 hover:ring-gray-300'}`}>
                    <img src={url} alt={`Option ${idx + 1}`} className="w-full h-full object-cover" />
                    {selectedVariationIndex === idx && (
                      <div className="absolute inset-0 bg-[#2FB6B2]/20 flex items-center justify-center">
                        <div className="w-5 h-5 bg-[#2FB6B2] rounded-full flex items-center justify-center">
                          <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                        </div>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-2">
              {['clean', 'editorial', 'bold', 'meme'].map(style => (
                <button key={style} onClick={() => setCoverStyle(style)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors ${coverStyle === style ? 'bg-[#2FB6B2] text-white' : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'}`}>
                  {style.charAt(0).toUpperCase() + style.slice(1)}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={coverMood} onChange={(e) => setCoverMood(e.target.value)} className="px-3 py-2 rounded-lg border border-gray-200 text-xs bg-white">
                <option value="">Mood: Auto</option>
                <option value="calm">Calm</option>
                <option value="bold">Bold</option>
                <option value="serious">Serious</option>
                <option value="funny">Funny</option>
                <option value="urgent">Urgent</option>
              </select>
              <div className="relative">
                <Input value={coverTheme} onChange={(e) => setCoverTheme(e.target.value)} placeholder="Theme..." className="text-xs h-auto py-2 pr-10" />
                <button type="button" onClick={() => toggleSpeechToText('theme')}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full transition-all ${isListening && listeningMode === 'theme' ? 'bg-[#F97316] text-white' : 'hover:bg-gray-100 text-gray-400'}`}>
                  <Mic className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button onClick={() => generateCoverArt(false)} disabled={isGeneratingCover} className="flex-1 bg-[#2FB6B2] hover:bg-[#229A9A]" size="sm">
              {isGeneratingCover ? (
                <><motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} className="w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" />Designing...</>
              ) : coverVariations.length > 0 ? (
                <><RotateCcw className="w-4 h-4 mr-2" />Regenerate</>
              ) : (
                <><Sparkles className="w-4 h-4 mr-2" />Generate</>
              )}
            </Button>
            {coverVariations.length > 0 && (
              <Button onClick={() => setShowPromptEditor(!showPromptEditor)} variant="outline" size="sm" className="px-3">
                <Sliders className="w-4 h-4" />
              </Button>
            )}
          </div>

          {showPromptEditor && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-2 pt-2 border-t border-gray-200">
              <label className="text-xs font-medium text-gray-700">Custom Prompt</label>
              <Textarea value={customPrompt} onChange={(e) => setCustomPrompt(e.target.value)} className="text-xs h-20 resize-none" placeholder="Describe the cover art style..." />
              <Button onClick={() => generateCoverArt(true)} disabled={isGeneratingCover} size="sm" variant="outline" className="w-full">Apply Custom Prompt</Button>
            </motion.div>
          )}
        </>
      )}

      {coverMode === 'upload' && (
        <div>
          {coverUrl ? (
            <div className="relative">
              <img src={coverUrl} alt="Cover" className="w-full h-48 object-cover rounded-lg" />
              <button onClick={() => setCoverUrl(null)} className="absolute top-2 right-2 p-2 bg-black/50 hover:bg-black/70 rounded-full transition-colors">
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
          ) : (
            <label className="w-full h-48 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center gap-2 hover:border-[#2FB6B2] hover:bg-gray-100 transition-colors cursor-pointer">
              <input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) handleCoverUpload(file); }} className="hidden" />
              <Image className="w-8 h-8 text-gray-400" />
              <p className="text-sm text-gray-600">Upload Image</p>
              <p className="text-xs text-gray-400">Square 3000x3000px recommended</p>
            </label>
          )}
        </div>
      )}
    </div>
  );
}