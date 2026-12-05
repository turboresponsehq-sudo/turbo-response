import { describe,it,expect } from "vitest";
import { estimateVoiceResponseUsd } from "./governmentVoiceUsage";
describe("Realtime voice usage estimates",()=>{
  it("applies separate cached and uncached modality rates",()=>{
    expect(estimateVoiceResponseUsd({input_tokens:1000,output_tokens:200,input_token_details:{text_tokens:800,audio_tokens:200,cached_tokens_details:{text_tokens:600,audio_tokens:100}},output_token_details:{text_tokens:50,audio_tokens:150}})).toBeCloseTo((200*.6+600*.06+100*10+100*.3+50*2.4+150*20)/1e6,10);
  });
  it("prices unspecified tokens conservatively",()=>expect(estimateVoiceResponseUsd({input_tokens:100,output_tokens:100})).toBeCloseTo(.003,10));
  it("does not subtract excessive cached tokens",()=>expect(estimateVoiceResponseUsd({input_tokens:10,input_token_details:{audio_tokens:10,cached_tokens_details:{audio_tokens:100}}})).toBeCloseTo(.000003,10));
});
