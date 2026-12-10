alter table public.ai_modes add column cached_input_usd_per_million numeric(18,8);
alter table public.ai_modes add constraint ai_modes_cache_price check(cached_input_usd_per_million is null or (cached_input_usd_per_million>=0 and cached_input_usd_per_million<=input_usd_per_million));
alter table public.ai_modes add constraint ai_modes_enabled_cache_price check(not enabled or cached_input_usd_per_million is not null);
alter table public.ai_requests add column pricing_snapshot jsonb;
alter table public.ai_requests add column cached_input_tokens bigint check(cached_input_tokens>=0);