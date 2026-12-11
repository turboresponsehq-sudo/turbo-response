import { describe,it,expect } from "vitest";
import { buildGovernmentLiveSession,parseGovernmentLiveAnswer,estimateLiveVoiceUsd } from "./governmentLivePilot";
describe("Government Intelligence GPT-Live pilot",()=>{
 it("separates voice from application-managed delegation",()=>{
  const r=buildGovernmentLiveSession("v=0\r\n");
  expect(r.session.model).toBe("gpt-live-1.1");
  expect(r.session.delegation.type).toBe("client");
  expect(r.session.store).toBe(false);
  expect(r.session.client.data_channel.allowed_client_events).toEqual([]);
  expect(r.transport.type).toBe("webrtc");
 });
 it("prices active and standby time independently",()=>expect(estimateLiveVoiceUsd(120,60)).toBeCloseTo(.12,8));
 it("rejects invalid offers and answers",()=>{
  expect(()=>buildGovernmentLiveSession("bad")).toThrow();
  expect(()=>parseGovernmentLiveAnswer({session:{id:"not-live"}})).toThrow();
 });
 it("retains the provider session ID for trusted attachment",()=>{
  expect(parseGovernmentLiveAnswer({session:{id:"live_example"},transport:{type:"webrtc",sdp:"v=0"}}).sideband).toBe("wss://api.openai.com/v1/live/sessions/live_example/attach");
 });
});
