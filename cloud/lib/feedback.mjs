import {ApiError} from './domain.mjs';
export function feedbackInput(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['name','rating','review','improvement','platform','version','agree','website'].includes(k)))throw new ApiError(400,'Invalid feedback.');
 if(body.website)throw new ApiError(400,'Feedback could not be submitted.');
 const {name='',rating,review,improvement='',platform,version,agree}=body;
 if(agree!==true||typeof name!=='string'||!name.trim()||name.length>60||typeof review!=='string'||review.trim().length<3||review.length>1500||typeof improvement!=='string'||improvement.length>1500||!Number.isInteger(rating)||rating<1||rating>5||!['android','windows','mac','ios','web'].includes(platform)||typeof version!=='string'||!/^[0-9][A-Za-z0-9.+-]{0,39}$/.test(version))throw new ApiError(400,'Enter your name, choose 1–5 stars, write a short review and accept the feedback notice.');
 return{name:name.trim(),rating,review:review.trim(),improvement:improvement.trim(),platform,version};
}
