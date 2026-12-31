// Enable after adding the matching Cloudflare custom domain to wrangler.jsonc.
export function guestHost(env){
 const label=env.GUEST_SUBDOMAIN
 if(!label||label==='wedding'||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))return ''
 return label+'.drack.online'
}
export function guestRoute(path){
 return ['/', '/unggah','/gift-qr','/api/drop','/api/upload','/api/video','/api/invite','/api/music','/api/respond'].includes(path)||
  path.startsWith('/media/')||path.startsWith('/fonts/')||path.startsWith('/assets/')||
  /^\/(?:order|artwork|embun|garden|guest|app|paper|photo|premiere|style|theme|vectors|ornaments|guest-media|drop)\.(?:css|js)$/.test(path)
}
