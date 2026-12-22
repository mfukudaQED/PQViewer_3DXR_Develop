// Consent-gated analytics shared by PQViewer products.
const FORMAT_IDS = new Set(['xyz','extxyz','cif','openmx','openmx-out','openmx-md','vasp','vasp-xml','vasp-outcar','qe','qe-xml','qe-out','optimade','cube','fieldcube','json','out','xml']);

export function createAnalytics({measurementId, stableOrigin, stablePaths, storageKey, pageLocation, pageTitle, cookiePrefix}, env=globalThis) {
  const disabledKey='ga-disable-'+measurementId;
  const document=env.document;
  let consent='unset', tag=null, ready=false, initialized=false, pageSent=false;
  const pending=[];
  const eligible=()=> {
    const loc=env.location;
    return !!document && /^G-[A-Z0-9]+$/.test(measurementId) && env.top===env &&
      !env.navigator?.webdriver && loc?.origin===stableOrigin &&
      stablePaths.includes(loc.pathname) && !loc.search && !loc.hash;
  };
  const online=()=>env.navigator?.onLine!==false;
  const stored=()=>{try{return env.localStorage.getItem(storageKey);}catch{return null;}};
  const send=(...args)=>{try{env.gtag?.(...args);}catch{/* Analytics never blocks the viewer. */}};
  const metadata={page_location:pageLocation,page_title:pageTitle,page_referrer:''};
  function start(){
    if(!eligible()||!online()||consent!=='allowed'||tag||ready)return;
    try{
      env[disabledKey]=false;
      env.dataLayer=env.dataLayer||[];
      env.gtag=function(){env.dataLayer.push(arguments);};
      const script=document.createElement('script');
      tag=script;
      script.async=true;
      script.referrerPolicy='no-referrer';
      script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(measurementId);
      script.onload=()=>{
        if(tag!==script||consent!=='allowed'||!eligible())return;
        if(!online()){tag=null;script.remove();return;}
        ready=true;
        send('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
        send('js',new Date());
        send('config',measurementId,{...metadata,send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,cookie_prefix:cookiePrefix,cookie_path:new URL(pageLocation).pathname,cookie_domain:'none'});
        if(!pageSent){send('event','page_view',{...metadata,send_to:measurementId});pageSent=true;}
        for(const format of pending.splice(0))trackFileFormat(format);
      };
      script.onerror=()=>{if(tag===script){tag=null;ready=false;script.remove();}};
      document.head.appendChild(script);
    }catch{tag=null;ready=false;}
  }
  function apply(value){
    consent=value;
    if(value==='allowed'){
      if(eligible())env[disabledKey]=false;
      start();
    }else{
      env[disabledKey]=true;
      pending.length=0;
      if(tag&&!ready){tag.remove();tag=null;}
    }
  }
  function setConsent(enabled){
    if(!eligible())return false;
    const next=enabled===true?'allowed':'declined';
    try{env.localStorage.setItem(storageKey,next);}catch{/* Session-only consent. */}
    apply(next);
    return true;
  }
  function init(){
    if(!eligible())return false;
    if(initialized)return true;
    initialized=true;
    const value=stored();
    apply(value==='allowed'||value==='declined'?value:'unset');
    env.addEventListener?.('storage',event=>{if(event.key===storageKey){const v=stored();apply(v==='allowed'||v==='declined'?v:'unset');}});
    env.addEventListener?.('online',start);
    return true;
  }
  function trackFileFormat(format){
    if(!eligible()||!online()||consent!=='allowed'||!FORMAT_IDS.has(format))return false;
    if(!ready){if(tag&&pending.length<64){pending.push(format);return true;}return false;}
    send('event','pqv_file_import',{file_format:format,...metadata,send_to:measurementId});
    return true;
  }
  return Object.freeze({init,setConsent,trackFileFormat,getConsent:()=>consent,isEligible:eligible});
}