async function compress(file){
 if(!file||!file.size||file.size>20000000)throw Error('Pilih foto maksimal 20 MB.')
 const bitmap=await createImageBitmap(file)
 const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
 const canvas=document.createElement('canvas')
 canvas.width=bitmap.width*scale;canvas.height=bitmap.height*scale
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
 bitmap.close()
 return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85))
}
