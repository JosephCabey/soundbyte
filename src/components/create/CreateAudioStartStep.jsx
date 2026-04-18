import React from 'react';
import { motion } from 'framer-motion';
import { Mic, Lock, MoreVertical, Smile, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import GenerateFromTopicPanel from './GenerateFromTopicPanel';

export default function CreateAudioStartStep({
  caption,
  setCaption,
  durationOption,
  setDurationOption,
  isImprovingCaption,
  improveCaption,
  isGeneratingTags,
  generateTags,
  drafts,
  loadDraft,
  setDraftToDelete,
  startRecording,
  textareaRef,
  captionState,
  isListening,
  toggleSpeechToText,
  insertEmoji,
  popularEmojis,
  onScriptGenerated,
  onCoverArtGenerated,
  onTagsGenerated,
  setSelectedTags,
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-col h-full"
    >
      {/* Generate from Topic Panel */}
      <GenerateFromTopicPanel
        durationOption={durationOption}
        onScriptGenerated={onScriptGenerated}
        onCoverArtGenerated={onCoverArtGenerated}
        onTagsGenerated={onTagsGenerated}
      />

      <div className="relative flex-1 mb-6">
        <Textarea
          ref={textareaRef}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="What's on your mind?"
          className="flex-1 border-none text-lg resize-none focus-visible:ring-0 pr-24"
        />
        <div className="absolute top-3 right-3 flex gap-1">
          <button
            type="button"
            onClick={() => {}}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
            title="AI Script Generator"
          >
            <Sparkles className="w-5 h-5 text-purple-500" />
          </button>
          <div className="relative">
            {captionState !== 'idle' && (
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 5 }}
                className="absolute -top-6 right-0 whitespace-nowrap text-xs font-medium"
              >
                {captionState === 'listening' && (
                  <span className="text-[#F97316]">Listening...</span>
                )}
                {captionState === 'transcribing' && (
                  <span className="text-[#F97316]">Transcribing...</span>
                )}
              </motion.div>
            )}
            <motion.button
              type="button"
              onClick={() => toggleSpeechToText('caption')}
              className={`relative p-2 rounded-full transition-all ${
                captionState === 'listening' || captionState === 'transcribing'
                  ? 'bg-[#F97316] text-white shadow-lg'
                  : 'hover:bg-gray-100 text-gray-400'
              }`}
            >
              <Mic className="w-5 h-5" />
            </motion.button>
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                <Smile className="w-5 h-5 text-gray-400" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-3 z-[110]" align="end">
              <p className="text-xs font-medium text-gray-700 mb-2">Emojis</p>
              <div className="grid grid-cols-6 gap-1 max-h-48 overflow-y-auto">
                {popularEmojis.map((emoji, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => insertEmoji(emoji)}
                    className="text-2xl p-2 hover:bg-gray-100 rounded transition-colors"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Duration Toggle */}
      <div className="mb-4 flex items-center justify-between">
        <label className="text-sm font-medium text-gray-700">Duration</label>
        <div className="flex gap-2 bg-gray-100 rounded-full p-1">
          {[15, 30, 60].map((duration) => (
            <button
              key={duration}
              onClick={() => setDurationOption(duration)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                durationOption === duration
                  ? 'bg-[#2FB6B2] text-white'
                  : 'text-gray-700 hover:text-gray-900'
              }`}
            >
              {duration}s
            </button>
          ))}
        </div>
      </div>

      {/* Word Count Info */}
      {durationOption && (
        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <p className="text-xs font-medium text-blue-900">
            Word limit: {durationOption === 15 ? '40' : durationOption === 30 ? '85' : '170'} words
          </p>
          <p className="text-xs text-blue-700 mt-1">
            Current: {caption.split(/\s+/).filter(w => w.length > 0).length} words
          </p>
        </div>
      )}

      {/* AI Actions Row */}
      {caption && (
        <div className="flex gap-2 mb-4">
          <Button
            type="button"
            onClick={improveCaption}
            disabled={isImprovingCaption}
            variant="outline"
            size="sm"
            className="flex-1 text-purple-600 border-purple-200 hover:bg-purple-50"
          >
            {isImprovingCaption ? '...' : 'Improve Caption'}
          </Button>
          <Button
            type="button"
            onClick={generateTags}
            disabled={isGeneratingTags}
            variant="outline"
            size="sm"
            className="flex-1 text-blue-600 border-blue-200 hover:bg-blue-50"
          >
            {isGeneratingTags ? '...' : 'Generate Tags'}
          </Button>
        </div>
      )}

      {/* Saved Drafts */}
      {drafts && drafts.length > 0 && (
        <div className="mb-6">
          <p className="text-sm font-medium text-gray-700 mb-3">Continue from draft:</p>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {drafts.map((draft) => (
              <motion.div
                key={draft.id}
                drag="x"
                dragConstraints={{ left: -80, right: 0 }}
                dragElastic={0.1}
                onDragEnd={(e, info) => {
                  if (info.offset.x < -60) {
                    setDraftToDelete(draft);
                  }
                }}
                className="relative bg-gray-50 rounded-lg p-3 cursor-pointer hover:bg-gray-100"
                onClick={() => loadDraft(draft)}
              >
                <p className="text-sm font-medium text-gray-900 truncate">
                  {draft.title || draft.caption_text?.substring(0, 40) || 'Untitled Draft'}
                </p>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                  <span>{draft.audio_file_url ? '🎙️ Audio' : '📝 Text'}</span>
                  <span>•</span>
                  <span>{new Date(draft.updated_date).toLocaleDateString()}</span>
                  {draft.visibility === 'private' && (
                    <>
                      <span>•</span>
                      <Lock className="w-3 h-3" />
                    </>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-center">
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={startRecording}
          className="w-24 h-24 bg-[#F97316] rounded-full flex items-center justify-center shadow-lg hover:shadow-xl transition-shadow"
          style={{ boxShadow: '0 8px 24px rgba(249, 115, 22, 0.3)' }}
        >
          <Mic className="w-12 h-12 text-white" />
        </motion.button>
      </div>
    </motion.div>
  );
}