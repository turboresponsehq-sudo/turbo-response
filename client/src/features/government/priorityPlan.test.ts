import { describe, expect, it } from "vitest";
import { buildPlan, priorityReason, rankTasks, type PlanningTask } from "./priorityPlan";
const task=(id:string,fields:Partial<PlanningTask>={}):PlanningTask=>({id,category:"housing",done:false,...fields});
const today="2026-12-05";
describe("client priority planner",()=>{
  it("puts entered deadlines before high priority and focus, and excludes completed and waiting tasks",()=>{
    const tasks=[task("focus"),task("high",{category:"business",priority:"high"}),task("soon",{dueDate:"2026-12-07"}),task("late",{dueDate:"2026-12-01"}),task("today",{dueDate:today}),task("done",{done:true}),task("wait",{stage:"waiting"})];
    expect(rankTasks(tasks,"housing",today).map(t=>t.id)).toEqual(["late","today","soon","high","focus"]);
  });
  it("does not claim unassigned items are active client work",()=>{
    const p=buildPlan([task("research")],"housing",today);
    expect(p.client).toHaveLength(0);expect(p.research).toHaveLength(1);expect(p.suggested).toBe(true);expect(p.phase).toBe("Research & verification");
  });
  it("uses confirmed client responsibilities for the next action",()=>{
    const p=buildPlan([task("research",{priority:"high"}),task("client",{responsibility:"client"})],"housing",today);
    expect(p.first?.id).toBe("client");expect(p.suggested).toBe(false);
  });
  it("reports waiting and completed actions without implying an award or approval",()=>{
    const p=buildPlan([task("waiting",{stage:"waiting"}),task("done",{done:true})],"housing",today);
    expect(p.first).toBeUndefined();expect(p.waiting).toHaveLength(1);expect(p.completed).toBe(1);expect(p.phase).toBe("Waiting for responses");
  });
  it("does not invent urgency for tasks without dates or priorities",()=>{
    expect(priorityReason(task("plain"),today)).toBe("");
    expect(priorityReason(task("late",{dueDate:"2026-12-01"}),today)).toBe("Overdue");
  });
  it("puts a recorded appeal deadline ahead of routine assigned work",()=>{
    const p=buildPlan([task("routine",{responsibility:"client"}),task("denial",{category:"business",stage:"waiting",application:{status:"denied",appealDeadline:"2026-12-06"}})],"housing",today);
    expect(p.first?.id).toBe("denial");expect(p.waiting).toHaveLength(0);expect(p.reason).toBe("Due soon");expect(p.nextStep).toContain("appeal deadline");
  });
  it("gives a next step from the saved goal without asking the client to pick",()=>{
    const p=buildPlan([task("business",{category:"business"}),task("housing")],"housing",today);
    expect(p.first?.id).toBe("housing");expect(p.reason).toBe("Matches your most important goal");
  });
  it("distinguishes a submitted application from a new lead",()=>{
    const p=buildPlan([task("submitted",{application:{status:"applied"}})],"housing",today);
    expect(p.nextStep).toContain("Watch your mail");
  });
});
