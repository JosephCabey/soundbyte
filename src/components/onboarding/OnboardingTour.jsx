import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { X, ChevronRight, ChevronLeft } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export default function OnboardingTour() {
  const queryClient = useQueryClient();
  const [showTour, setShowTour] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const { data: flows } = useQuery({
    queryKey: ['onboardingFlows'],
    queryFn: () => base44.entities.OnboardingFlow.list(),
    enabled: !!user,
  });

  const { data: progress } = useQuery({
    queryKey: ['onboardingProgress', user?.email],
    queryFn: () => base44.entities.OnboardingProgress.filter({ user_id: user.email }),
    enabled: !!user?.email,
  });

  const { data: steps } = useQuery({
    queryKey: ['onboardingSteps', flows?.[0]?.id],
    queryFn: () => base44.entities.OnboardingStep.filter({ flow_id: flows[0].id }, 'step_index'),
    enabled: !!flows?.[0]?.id,
  });

  const completeStepMutation = useMutation({
    mutationFn: async () => {
      const flowId = flows[0].id;
      const existingProgress = progress?.[0];

      if (existingProgress) {
        await base44.entities.OnboardingProgress.update(existingProgress.id, {
          current_step: currentStep + 1,
          completed: currentStep + 1 >= steps.length,
          completed_at: currentStep + 1 >= steps.length ? new Date().toISOString() : null
        });
      } else {
        await base44.entities.OnboardingProgress.create({
          user_id: user.email,
          flow_id: flowId,
          current_step: currentStep + 1,
          completed: currentStep + 1 >= steps.length,
          completed_at: currentStep + 1 >= steps.length ? new Date().toISOString() : null
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['onboardingProgress'] });
    },
  });

  useEffect(() => {
    if (user && flows && progress) {
      const userRole = user.user_role || 'user';
      const relevantFlow = flows.find(f => f.role_scope === userRole || f.role_scope === 'all');
      
      if (relevantFlow && !progress?.[0]?.completed) {
        setShowTour(true);
      }
    }
  }, [user, flows, progress]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      completeStepMutation.mutate();
      setCurrentStep(currentStep + 1);
    } else {
      completeStepMutation.mutate();
      setShowTour(false);
    }
  };

  const handleSkip = async () => {
    if (confirm('Skip onboarding tour?')) {
      const existingProgress = progress?.[0];
      if (existingProgress) {
        await base44.entities.OnboardingProgress.update(existingProgress.id, {
          skipped: true,
          completed: true
        });
      } else if (flows?.[0]) {
        await base44.entities.OnboardingProgress.create({
          user_id: user.email,
          flow_id: flows[0].id,
          skipped: true,
          completed: true
        });
      }
      queryClient.invalidateQueries({ queryKey: ['onboardingProgress'] });
      setShowTour(false);
    }
  };

  if (!showTour || !steps || steps.length === 0) return null;

  const step = steps[currentStep];

  return (
    <Dialog open={showTour} onOpenChange={setShowTour}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle>{step.title}</DialogTitle>
            <Button variant="ghost" size="icon" onClick={handleSkip}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="py-6">
          <p className="text-gray-600 whitespace-pre-wrap">{step.body}</p>
        </div>

        <div className="flex items-center justify-between border-t pt-4">
          <div className="flex items-center gap-2">
            {steps.map((_, idx) => (
              <div
                key={idx}
                className={`w-2 h-2 rounded-full ${
                  idx === currentStep ? 'bg-purple-600' : 'bg-gray-300'
                }`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {currentStep > 0 && (
              <Button variant="outline" onClick={() => setCurrentStep(currentStep - 1)}>
                <ChevronLeft className="w-4 h-4 mr-1" />
                Back
              </Button>
            )}
            <Button onClick={handleNext} className="bg-purple-600 hover:bg-purple-700">
              {currentStep < steps.length - 1 ? (
                <>
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
                </>
              ) : (
                'Finish'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}