/** Runs before paint (site layout): show the splash once per browser session, never with reduced motion. */
export const splashInitScript = `(()=>{try{if(sessionStorage.getItem("deftly.splash")||matchMedia("(prefers-reduced-motion: reduce)").matches)return;sessionStorage.setItem("deftly.splash","1");document.documentElement.setAttribute("data-splash","")}catch(e){}})()`;
