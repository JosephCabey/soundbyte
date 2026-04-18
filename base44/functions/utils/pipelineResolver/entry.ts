/**
 * Shared Pipeline Resolver
 * Used by auto-publish jobs and Draft UI to determine the next generation step
 * 
 * Hard rule: Only check SAVED OUTPUTS, never use *_status fields
 */

/**
 * Check if script is ready
 * @param {Object} draft - Draft entity
 * @returns {boolean} True if script exists and has meaningful length
 */
export const hasScript = (draft) => {
  const script = draft?.script_final_text || draft?.script_text || draft?.script_generated_text || '';
  return typeof script === 'string' && script.trim().length > 50;
};

/**
 * Check if title is ready
 * @param {Object} draft - Draft entity
 * @returns {boolean} True if title exists and has meaningful length
 */
export const hasTitle = (draft) => {
  const title = draft?.title || '';
  return typeof title === 'string' && title.trim().length > 3;
};

/**
 * Check if audio is ready
 * @param {Object} draft - Draft entity
 * @returns {boolean} True if audio URL exists and is valid
 */
export const hasAudio = (draft) => {
  const audioUrl = draft?.audio_url || draft?.tts_preview_url || '';
  return typeof audioUrl === 'string' && audioUrl.startsWith('http');
};

/**
 * Check if cover image is ready
 * @param {Object} draft - Draft entity
 * @returns {boolean} True if image URL exists and is valid
 */
export const hasImage = (draft) => {
  const imageUrl = draft?.artwork_url || '';
  return typeof imageUrl === 'string' && imageUrl.startsWith('http');
};

/**
 * Resolve the next step in the pipeline
 * @param {Object} draft - Draft entity
 * @returns {string} Next step: "SCRIPT", "TITLE", "AUDIO", "IMAGE", or "PUBLISH"
 */
export const resolveNextStep = (draft) => {
  if (!hasScript(draft)) {
    return 'SCRIPT';
  }
  if (!hasTitle(draft)) {
    return 'TITLE';
  }
  if (!hasAudio(draft)) {
    return 'AUDIO';
  }
  if (!hasImage(draft)) {
    return 'IMAGE';
  }
  return 'PUBLISH';
};

/**
 * Get a human-readable description of the next step
 * @param {string} step - Step from resolveNextStep
 * @returns {string} Display text
 */
export const getStepLabel = (step) => {
  const labels = {
    SCRIPT: 'Generate Script',
    TITLE: 'Generate Title',
    AUDIO: 'Generate Audio',
    IMAGE: 'Generate Cover Art',
    PUBLISH: 'Ready to Publish',
  };
  return labels[step] || 'Unknown';
};

/**
 * Get all completed steps
 * @param {Object} draft - Draft entity
 * @returns {Array} Array of completed step names
 */
export const getCompletedSteps = (draft) => {
  const steps = [];
  if (hasScript(draft)) steps.push('SCRIPT');
  if (hasTitle(draft)) steps.push('TITLE');
  if (hasAudio(draft)) steps.push('AUDIO');
  if (hasImage(draft)) steps.push('IMAGE');
  return steps;
};

/**
 * Get progress percentage
 * @param {Object} draft - Draft entity
 * @returns {number} Progress 0-100
 */
export const getProgressPercent = (draft) => {
  const completed = getCompletedSteps(draft).length;
  return (completed / 4) * 100;
};