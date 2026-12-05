// Public reference links from the existing assistance plan. These are
// starting points, not live verification of funding, rules or individual rights.
export function publicProgramReferences(title:string){
  const refs:{label:string;url:string}[]=[];
  if(/\bCSBG\b|community services block grant/i.test(title))refs.push({label:"Georgia CSBG hearing policy",url:"https://pamms.dhs.ga.gov/dfcs/csbg/900/"});
  if(/\bLIHEAP\b|utility assistance/i.test(title))refs.push({label:"Georgia LIHEAP hearing policy",url:"https://pamms.dhs.ga.gov/dfcs/liheap/700/"});
  if(/\bHOME-ARP\b|PCCI|Christian City|Latin American Association/i.test(title))refs.push({label:"Georgia DCA housing navigation program",url:"https://dca.georgia.gov/affordable-housing/special-needs-housing/housing-navigation-program"});
  if(/WorkSource|\bWIOA\b|workforce training/i.test(title))refs.push({label:"Federal WIOA grievance rule",url:"https://www.law.cornell.edu/cfr/text/20/683.600"});
  if(/Atlanta Housing|HomeFlex|voucher/i.test(title))refs.push({label:"Atlanta Housing official site",url:"https://www.atlantahousing.org/"});
  if(/records|accountability/i.test(title))refs.push({label:"Georgia Open Records Act information",url:"https://law.georgia.gov/"});
  return refs;
}
