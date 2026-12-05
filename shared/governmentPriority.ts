export type PlanningTask = {
  id:string; category:string; done:boolean;
  responsibility?:"client"|"research";
  priority?:"high"|"normal";
  stage?:"queued"|"ready"|"waiting"|"in_progress";
  dueDate?:string;
  application?:{status:string;appealDeadline?:string};
};

export function localDate(date = new Date()) {
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
  const part=(type:string)=>parts.find(p=>p.type===type)?.value??"";
  return part("year")+"-"+part("month")+"-"+part("day");
}

function daysUntil(date:string|undefined,today:string):number {
  if (!date) return Number.POSITIVE_INFINITY;
  const days=(Date.parse(date+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/86400000;
  return Number.isFinite(days)?days:Number.POSITIVE_INFINITY;
}

// Dates are entered by the owner. Never infer an agency or appeal deadline.
export function effectiveDueDate(task:PlanningTask){
  const appeal=task.application?.status==="denied"?task.application.appealDeadline:undefined;
  return [task.dueDate,appeal].filter((d):d is string=>Boolean(d)).sort()[0];
}
function requiresAppealReview(task:PlanningTask){return task.application?.status==="denied"&&Boolean(task.application.appealDeadline);}
function actionable(task:PlanningTask){return !task.done&&(task.stage!=="waiting"||requiresAppealReview(task));}
export function priorityReason(task:PlanningTask,today:string) {
  const days=daysUntil(effectiveDueDate(task),today);
  if(days<0) return "Overdue";
  if(days===0) return "Due today";
  if(days<=7) return "Due soon";
  if(task.priority==="high") return "High priority";
  return "";
}

export function nextStepFor(task:PlanningTask){
  switch(task.application?.status){
    case "denied": return task.application.appealDeadline?"Check the denial letter and protect your appeal deadline.":"Get the written reason and check which appeal rights apply.";
    case "applied": case "waiting": return "Watch your mail and email. Save the agency's reply and any due dates.";
    case "appealed": return "Keep proof of the appeal and watch for the next notice.";
    case "approved": return "Check the approval terms and any next steps.";
    case "closed": return "Review why this was closed before taking further action.";
    default: return "Check the program rules and application requirements before applying.";
  }
}
export function rankTasks<T extends PlanningTask>(tasks:T[],focus:string|undefined,today:string):T[] {
  const score=(t:T)=> {
    const days=daysUntil(effectiveDueDate(t),today);
    return [days<0?0:days===0?1:days<=7?2:t.priority==="high"?3:4,
      days, t.category===focus?0:1];
  };
  return tasks.filter(actionable).map((task,index)=>({task,index,rank:score(task)}))
    .sort((a,b)=>{
      for(let i=0;i<a.rank.length;i++){if(a.rank[i]!==b.rank[i])return a.rank[i]<b.rank[i]?-1:1;}
      return a.index-b.index;
    }).map(x=>x.task);
}

export function buildPlan<T extends PlanningTask>(tasks:T[],focus:string|undefined,today:string) {
  const ranked=rankTasks(tasks,focus,today);
  const client=ranked.filter(t=>t.responsibility==="client");
  // Imported opportunities remain a review queue until explicitly assigned.
  const research=ranked.filter(t=>t.responsibility!=="client");
  const waiting=tasks.filter(t=>!t.done&&!actionable(t));
  const completed=tasks.filter(t=>t.done).length;
  const phase=!tasks.length?"Intake":ranked.length?(client.length?"Action & research":"Research & verification"):waiting.length?"Waiting for responses":"Actions completed";
  // Prefer explicitly assigned client work. For unassigned plans, provide a
  // review suggestion, not a fabricated urgent task or verified entitlement.
  const first=ranked.find(t=>daysUntil(effectiveDueDate(t),today)<=7)??client[0]??research[0];
  const suggested=Boolean(first&&first.responsibility!=="client");
  const reason=first?(priorityReason(first,today)||(first.responsibility==="client"?"Your assigned task":first.category===focus?"Matches your most important goal":"Next task to check")):"";
  return {client,research,waiting,completed,phase,first,suggested,reason,nextStep:first?nextStepFor(first):null};
}
