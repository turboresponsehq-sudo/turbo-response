// Published GPT-Realtime-2.1 mini prices, checked December 5, 2026.
// Estimates only: not an invoice, a provider quota, or a tamper-proof cap.
type Detail={text_tokens?:number;audio_tokens?:number;cached_tokens?:number;cached_tokens_details?:{text_tokens?:number;audio_tokens?:number}};
export type VoiceUsage={input_tokens?:number;output_tokens?:number;input_token_details?:Detail;output_token_details?:Detail};
const n=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:0;
export const VOICE_SOFT_CALL_LIMIT_USD=0.20;
export const VOICE_MAX_RESPONSES=16;
export function estimateVoiceResponseUsd(u:VoiceUsage){
  const i=u.input_token_details||{},o=u.output_token_details||{};
  const ia=n(i.audio_tokens),it=n(i.text_tokens),oa=n(o.audio_tokens),ot=n(o.text_tokens);
  const ca=Math.min(ia,n(i.cached_tokens_details?.audio_tokens)),ct=Math.min(it,n(i.cached_tokens_details?.text_tokens));
  // If an API event omits modalities, conservatively price unclassified tokens at audio rates.
  const extraIn=Math.max(0,n(u.input_tokens)-ia-it),extraOut=Math.max(0,n(u.output_tokens)-oa-ot);
  return ((ia-ca)*10+ca*.30+(it-ct)*.60+ct*.06+oa*20+ot*2.4+extraIn*10+extraOut*20)/1e6;
}
