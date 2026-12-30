async function compress(file,transparent=false){
 if(!file||!file.size||file.size>20000000)throw Error('Pilih foto maksimal 20 MB.')
 const bitmap=await createImageBitmap(file)
 const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
 const canvas=document.createElement('canvas')
 canvas.width=bitmap.width*scale;canvas.height=bitmap.height*scale
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
 bitmap.close()
 const format=transparent&&['image/png','image/webp'].includes(file.type)?'image/webp':'image/jpeg'
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,format,.85))
 if(!blob)throw Error('Foto tidak dapat diproses.')
 return blob
}
