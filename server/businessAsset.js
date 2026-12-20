// Only parse stored URLs after the caller's access to the media row is verified.
// Cloudinary can include a delivery signature before the asset version.
export function businessAsset(value,cloud){
  if(typeof value!=='string')return null
  const prefix='https://res.cloudinary.com/'+cloud+'/'
  if(!value.startsWith(prefix))return null
  const match=/^(image|raw)\/authenticated\/(?:s--[\w-]+--\/)?v\d+\/([\w-]+)\.(\w+)$/.exec(value.slice(prefix.length))
  if(!match)return null
  const [,type,id,format]=match
  return {type,id,format}
}
