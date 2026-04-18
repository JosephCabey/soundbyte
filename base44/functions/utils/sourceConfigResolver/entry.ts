/**
 * Canonical source configuration resolver
 * Merges draft and channel source configs with fallback hierarchy
 */
export function resolveSourceConfig(draft, channel) {
  return {
    provider_ids:
      draft?.source_provider_ids?.length > 0
        ? draft.source_provider_ids
        : channel?.source_provider_ids || [],
    
    max_sources:
      draft?.max_sources_per_draft ?? channel?.max_sources_per_draft ?? 5,
    
    recency_hours:
      draft?.news_recency_hours ?? channel?.news_recency_hours ?? 24,
  };
}

/**
 * Check if source config is valid (has at least one provider)
 */
export function isSourceConfigValid(sourceConfig) {
  return sourceConfig.provider_ids && sourceConfig.provider_ids.length > 0;
}

/**
 * Get debug info for troubleshooting
 */
export function getSourceConfigDebug(draft, channel, resolvedConfig) {
  return {
    resolved_source_providers: resolvedConfig.provider_ids,
    source_origin: draft?.source_provider_ids?.length > 0 ? 'draft' : 'channel',
    draft_has_config: !!draft?.source_provider_ids?.length,
    channel_has_config: !!channel?.source_provider_ids?.length,
    max_sources: resolvedConfig.max_sources,
    recency_hours: resolvedConfig.recency_hours,
  };
}