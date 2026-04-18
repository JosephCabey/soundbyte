import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Loader2, Copy, ChevronDown, ChevronUp } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';

export default function TrainingTestTab({ profileData, channel }) {
  const [testPrompt, setTestPrompt] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState(null);
  const [expandedPrompt, setExpandedPrompt] = useState(false);

  const handleTestGeneration = async () => {
    if (!testPrompt.trim()) {
      toast.error('Please enter a test prompt');
      return;
    }

    setTesting(true);
    try {
      const response = await base44.functions.invoke('testTrainingProfile', {
        channel_id: channel.id,
        training_profile: profileData,
        user_prompt: testPrompt,
      });

      if (response.data?.ok) {
        setTestResults(response.data.result);
        toast.success('✅ Test generation complete');
      } else {
        toast.error('Test failed: ' + (response.data?.error || 'Unknown error'));
      }
    } catch (error) {
      toast.error('Error: ' + error.message);
    } finally {
      setTesting(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  return (
    <div className="space-y-4">
      {/* Test Input */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Test Prompt</CardTitle>
          <p className="text-xs text-gray-600 mt-1">
            Generate a sample draft to verify profile rules are applied
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            value={testPrompt}
            onChange={(e) => setTestPrompt(e.target.value)}
            placeholder="e.g., Generate a post about upcoming album releases"
            className="h-24"
          />

          <Button
            onClick={handleTestGeneration}
            disabled={testing}
            className="w-full bg-purple-600 hover:bg-purple-700"
          >
            {testing ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Testing...
              </>
            ) : (
              '🧪 Test Generation'
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Test Results */}
      {testResults && (
        <>
          {/* Generated Script */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Generated Script</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 max-h-40 overflow-y-auto">
                <p className="text-sm text-gray-900">{testResults.script}</p>
              </div>
              <Button
                onClick={() => copyToClipboard(testResults.script)}
                variant="outline"
                size="sm"
              >
                <Copy className="w-3 h-3 mr-2" />
                Copy Script
              </Button>
            </CardContent>
          </Card>

          {/* Assembled Prompt */}
          <Card>
            <CardHeader>
              <button
                onClick={() => setExpandedPrompt(!expandedPrompt)}
                className="w-full flex items-center justify-between"
              >
                <CardTitle className="text-base">Assembled Prompt</CardTitle>
                {expandedPrompt ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              <p className="text-xs text-gray-600 mt-1">
                The full prompt sent to the AI generator
              </p>
            </CardHeader>
            {expandedPrompt && (
              <CardContent className="space-y-3">
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 max-h-48 overflow-y-auto font-mono text-xs">
                  <p className="text-gray-900 whitespace-pre-wrap">{testResults.assembled_prompt}</p>
                </div>
                <Button
                  onClick={() => copyToClipboard(testResults.assembled_prompt)}
                  variant="outline"
                  size="sm"
                >
                  <Copy className="w-3 h-3 mr-2" />
                  Copy Prompt
                </Button>
              </CardContent>
            )}
          </Card>

          {/* Applied Rules */}
          {testResults.applied_rules && testResults.applied_rules.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Applied Rules</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {testResults.applied_rules.map((rule, idx) => (
                    <div key={idx} className="flex items-start gap-2 bg-blue-50 p-3 rounded-lg border border-blue-200">
                      <span className="text-blue-600 font-semibold mt-0.5">✓</span>
                      <span className="text-sm text-blue-900">{rule}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Detected Entities */}
          {testResults.detected_entities && testResults.detected_entities.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Detected Entities</CardTitle>
                <p className="text-xs text-gray-600 mt-1">
                  People, companies, and subjects mentioned
                </p>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {testResults.detected_entities.map((entity, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 rounded-full bg-purple-100 border border-purple-200 text-sm text-purple-900"
                    >
                      {entity}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Warnings */}
          {testResults.warnings && testResults.warnings.length > 0 && (
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader>
                <CardTitle className="text-base text-amber-900">⚠️ Warnings</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {testResults.warnings.map((warning, idx) => (
                    <div key={idx} className="text-sm text-amber-800">
                      • {warning}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}