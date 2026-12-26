// Three.js r180 bundles Binomial's Basis Universal transcoder. Replace the two
// generated Embind dispatch functions with equivalent typed closures, so that
// loading KTX2 inside a blob worker does not require a general JS eval permission.
export function staticTranscoder(source){
 const cut=(start,stop,replace)=>{
    const i=source.indexOf(start),j=source.indexOf(stop,i);
    if(i<0||j<=i)throw Error('Basis Universal wrapper revision changed. Check the Embind dispatch hooks.');
    source=source.slice(0,i)+replace+source.slice(j)
 };
 cut('function newFunc(constructor,argumentList)','var __embind_register_class_constructor=',String.raw`
 /* Modified for no-eval environments. */
 function craftInvokerFunction(label,signature,owner,dispatch,handle) {
    const method=signature[1]!==null&&owner!==null;
    const args=signature.slice(method?1:2);
    const result=signature[0];
    const stack=usesDestructorStack(signature);
    const fn=function(...inputs){
      if(inputs.length!==signature.length-2)throwBindingError(label+" received an unexpected argument count");
      if(method)inputs.unshift(this);
      const garbage=stack?[]:null;
      const converted=args.map((type,index)=>type.toWireType(garbage,inputs[index]));
      let answer;
      try{answer=dispatch(handle,...converted)}
      finally{
        if(garbage)runDestructors(garbage);
        else args.forEach((type,index)=>{const free=type.destructorFunction;if(free)free(converted[index])})
      }
      if(result.name!=="void")return result.fromWireType(answer)
    };
    Object.defineProperty(fn,"length",{value:signature.length-2});
    return createNamedFunction(label,fn)
 }
 `);
 cut('var __emval_get_method_caller=','var __emval_get_module_property=',String.raw`
 var __emval_get_method_caller=(count,ptr,kind)=>{
   const signature=emval_lookupTypes(count,ptr),result=signature.shift();
   const call=(instance,func,freeRef,address)=>{
      const values=signature.map(type=>{
         const v=type.readValueFromPointer(address);
         address+=type.argPackAdvance;return v
      });
      const value=kind===1?Reflect.construct(func,values):Reflect.apply(func,instance,values);
      if(!result.isVoid)return emval_returnValue(result,freeRef,value)
   };
   return emval_addMethodCaller(call)
 };
 `);
 return source
}
