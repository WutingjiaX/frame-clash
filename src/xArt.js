import {T,V} from './common.js';

const down=V(0,-1,0),direction=V(),upper=new T.Quaternion(),lower=new T.Quaternion();
export function foldArms(arm,elbow,side,weight){
 upper.setFromUnitVectors(down,direction.set(-side*.13,-.86,.76).normalize());
 lower.setFromUnitVectors(down,direction.set(-side*1.43,.27+side*.14,.22+side*.11).normalize());
 lower.premultiply(upper.clone().invert());
 arm.quaternion.slerp(upper,weight);elbow.quaternion.slerp(lower,weight)
}
