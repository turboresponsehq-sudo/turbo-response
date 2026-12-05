// The token arrives in a URL fragment, not an HTTP URL or server log.
const key="government_private_access";
const pattern=/^[a-f0-9]{64}$/;
export function isGovernmentPrivatePath(path=window.location.pathname){
  return /^\/government-access\/?$/.test(path);
}
export function prepareGovernmentPrivateAccess(){
  if(!isGovernmentPrivatePath())return;
  const token=new URLSearchParams(window.location.hash.slice(1)).get("access");
  if(token!==null){
    try{
      if(pattern.test(token))sessionStorage.setItem(key,token);
      else sessionStorage.removeItem(key);
    }catch{}
    window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);
  }
}
export function governmentAccessToken(){
  if(!isGovernmentPrivatePath())return null;
  try{const token=sessionStorage.getItem(key);return token&&pattern.test(token)?token:null;}catch{return null;}
}
export function clearGovernmentAccess(){
  try{sessionStorage.removeItem(key);}catch{}
}
