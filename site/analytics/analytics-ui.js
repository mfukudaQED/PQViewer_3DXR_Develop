import {createAnalytics} from './analytics.js';
import {analyticsConfig} from './analytics.config.js';
import {observeFileAttempts} from './file-formats.js';

const analytics=createAnalytics(analyticsConfig);
window.PQViewerAnalytics=analytics;
if(analytics.init()){
  const el=(name,text)=>{const node=document.createElement(name);if(text)node.textContent=text;return node;};
  const dialog=el('dialog');
  dialog.id='pqvAnalyticsConsent';
  dialog.setAttribute('aria-labelledby','pqvAnalyticsTitle');
  Object.assign(dialog.style,{position:'fixed',inset:'auto 12px 12px auto',margin:'0',width:'min(360px, calc(100vw - 24px))',maxWidth:'calc(100vw - 24px)',boxSizing:'border-box',padding:'16px',border:'1px solid var(--pqv-ui-line,#d6cdea)',borderRadius:'12px',background:'var(--pqv-ui-input,#fff)',color:'var(--pqv-ui-ink,#25203a)',fontFamily:'inherit',zIndex:'4000',boxShadow:'0 8px 28px rgba(0,0,0,.16)'});
  const title=el('strong','Usage Analytics');title.id='pqvAnalyticsTitle';
  const description=el('p','Help us understand the worldwide use of PQViewer. We collect basic visitor statistics and file types selected or dropped into the viewer. Your scientific data and file names are not collected by our analytics module.');
  const policy=el('a','Privacy Policy');policy.href=new URL('./privacy.html',import.meta.url).href;policy.target='_blank';policy.rel='noopener noreferrer';
  const status=el('p');status.setAttribute('aria-live','polite');
  const actions=el('div');Object.assign(actions.style,{display:'flex',gap:'8px',justifyContent:'flex-end',marginTop:'12px'});
  const decline=el('button','Decline'),allow=el('button','Allow');decline.type=allow.type='button';
  const open=()=>{status.textContent=analytics.getConsent()==='allowed'?'Analytics is currently allowed.':analytics.getConsent()==='declined'?'Analytics is currently declined.':'';if(!dialog.open)dialog.show();};
  decline.addEventListener('click',()=>{analytics.setConsent(false);dialog.close();});
  allow.addEventListener('click',()=>{analytics.setConsent(true);dialog.close();});
  dialog.addEventListener('cancel',event=>{event.preventDefault();analytics.setConsent(false);dialog.close();});
  actions.append(decline,allow);dialog.append(title,description,policy,status,actions);document.body.append(dialog);
  // Locate the existing appearance settings without modifying their HTML.
  const trigger=el('button','Usage Analytics');trigger.id='pqvAnalyticsSettings';trigger.type='button';
  trigger.addEventListener('click',open);
  const theme=document.getElementById('themePreset');
  const host=theme?.closest('.foldTabBody')||theme?.closest('.subgrp');
  if(host)host.prepend(trigger);
  else {
    Object.assign(trigger.style,{position:'fixed',bottom:'12px',right:'12px',zIndex:'3999'});
    document.body.append(trigger);
  }
  // Measure file selection attempts, not parser or rendering success.
  observeFileAttempts({track:analytics.trackFileFormat,enabled:()=>analytics.getConsent()==='allowed'&&analytics.isEligible()});
  if(analytics.getConsent()==='unset')open();
}