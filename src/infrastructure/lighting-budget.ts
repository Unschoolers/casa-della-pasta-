/** Layout for six perspective faces per static point light. No light is dropped. */
export function shadowArrayLayout(shadowCount:number,faceSize:number,maxLayers:number,maxSize:number){
  if(!Number.isInteger(shadowCount)||shadowCount<1||!Number.isInteger(faceSize)||faceSize<1)
    throw new Error('Invalid shadow array dimensions');
  const layers=shadowCount*6;
  if(layers>maxLayers||faceSize>maxSize)
    throw new Error('Full-resolution point shadow array exceeds GPU dimensions: '+layers+' layers, '+faceSize+' px');
  return {layers,faceSize,bytes:layers*faceSize*faceSize*4};
}

/** Two custom textures (light data, shadow array), one DFG lookup and one torch shadow.
 * The present world has no environment, transmission or other native light maps. */
export function assertSamplerBudget(maxTextures:number,materialTextures:number){
  const required=materialTextures+4;
  if(required>maxTextures)throw new Error('World shader requires '+required+' fragment samplers; device exposes '+maxTextures);
  return required;
}
