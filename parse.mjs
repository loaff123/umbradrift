// Inputs use plain decimals. Computed reports also contain signed doubles.
export function parse(text,report=false){
  const value=JSON.parse(text)
  const stack=[]
  const replay=report&&value&&Object.hasOwn(value,"input")
  let pending=false
  for(const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"(?:\s*:)?|[{}]|[-+0-9eE.]+/g)){
    if(token==="{"){
      stack.push({keys:new Set(),strict:pending||!replay||stack.at(-1)?.strict})
      pending=false
    }
    else if(token==="}")stack.pop()
    else if(stack.length&&token.endsWith(":")){
      const name=JSON.parse(token.slice(0,-1)),keys=stack.at(-1).keys
      pending=stack.length===1&&name==="input"
      if(keys.has(name))throw Error("Duplicate key")
      keys.add(name)
    }else if(/^[-0-9]/.test(token)&&(!Number.isFinite(+token)||(!replay||stack.at(-1)?.strict)&&!/^-?\d+(?:\.\d{1,6})?$/.test(token)))
      throw Error("Use plain signed decimals with up to six places")
  }
  return value
}
