/** localStorage key holding "light" | "dark". Absent means follow the OS ("Sistem"). */
export const THEME_KEY = "drack-omni-theme";

/**
 * Runs inline in <head> before paint. Always writes the resolved theme to
 * <html data-theme>, so CSS only needs one dark selector, and keeps following the OS
 * while the user's choice is "Sistem".
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_KEY)},d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)");var a=function(){var p=localStorage.getItem(k);d.dataset.theme=p==="dark"||p==="light"?p:(m.matches?"dark":"light")};a();m.addEventListener("change",a);window.addEventListener("storage",function(e){if(e.key===k)a()})}catch(e){}})();`;
