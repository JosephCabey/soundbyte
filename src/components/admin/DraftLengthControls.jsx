import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Loader2, Scissors, Maximize2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';

export default function DraftLengthControls({ draft, channel, onUpdate }) {
  const [processing, setProcessing] = useState(false);

  const wordCount = draft.word_count || draft.script_text?.split(/\s+/).length || 0;
  const estimatedSeconds = draft.estimated_seconds || Math.round((wordCount / 150) * 60);
  const targetSeconds = draft.target_seconds || channel?.default_target_seconds || 45;
  
  const diff = estimatedSeconds - targetSeconds;
  const quality = diff > 15 ? 'too_long' : diff < -10 ? 'too_short' : 'good';

  const handleAdjustLength = async (direction) => {
    setProcessing(true);
    try {
      const prompt = direction === 'shorten' 
        ? `Shorten this script to approximately ${targetSeconds} seconds (${Math.round(targetSeconds * 2.5)} words). Keep the same factual tone and key information but make it more concise. Remove redundancies and reduce examples:\n\n${draft.script_text}`
        : `Expand this script to approximately ${targetSeconds} seconds (${Math.round(targetSeconds * 2.5)} words). Add 1-2 context sentences, explain why it matters, and add a quick recap. Keep the same factual tone:\n\n${draft.script_text}`;

      const response = await base44.integrations.Core.InvokeLLM({
        prompt,
        response_json_schema: {
          type: "object",
          properties: {
            adjusted_script: { type: "string" }
          }
        }
      });

      const newWordCount = response.adjusted_script.split(/\s+/).length;
      const newEstimated = Math.round((newWordCount / 150) * 60);

      await base44.entities.AiByteDraft.update(draft.id, {
        script_text: response.adjusted_script,
        word_count: newWordCount,
        estimated_seconds: newEstimated
      });

      onUpdate();
    } catch (error) {
      alert(`Failed to adjust length: ${error.message}`);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-gray-700">Length Analysis</p>
          <div className="flex items-center gap-3 mt-1">
            <Badge variant="outline" className="text-xs">
              {wordCount} words
            </Badge>
            <Badge variant="outline" className="text-xs">
              Est: {estimatedSeconds}s
            </Badge>
            <Badge variant="outline" className="text-xs">
              Target: {targetSeconds}s
            </Badge>
          </div>
        </div>
        
        <Badge className={
          quality === 'too_long' ? 'bg-orange-100 text-orange-800' :
          quality === 'too_short' ? 'bg-blue-100 text-blue-800' :
          'bg-green-100 text-green-800'
        }>
          {quality === 'too_long' && `+${diff}s too long`}
          {quality === 'too_short' && `${Math.abs(diff)}s too short`}
          {quality === 'good' && '✓ Good length'}
        </Badge>
      </div>

      <div className="flex gap-2">
        <Button
          onClick={() => handleAdjustLength('shorten')}
          disabled={processing || quality === 'too_short'}
          variant="outline"
          size="sm"
          className="flex-1"
        >
          {processing ? (
            <Loader2 className="w-4 h-4 mr-1 animate-spin" />
          ) : (
            <Scissors className="w-4 h-4 mr-1" />
          )}
          Shorten to Target
        </Button>
        
        <Button
          onClick={() => handleAdjustLength('expand')}
          disabled={processing || quality === 'too_long'}
          variant="outline"
          size="sm"
          className="flex-1"
        >
          {processing ? (
            <Loader2 className="w-4 h-4 mr-1 animate-spin" />
          ) : (
            <Maximize2 className="w-4 h-4 mr-1" />
          )}
          Expand to Target
        </Button>
      </div>
    </div>
  );
}