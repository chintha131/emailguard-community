const STATES=Object.freeze({PASS:'PASS',FAIL:'FAIL',WARNING:'WARNING',INFO:'INFO',NOT_TESTED:'NOT_TESTED',NOT_AVAILABLE:'NOT_AVAILABLE',UNVERIFIED:'UNVERIFIED',BLOCKED:'BLOCKED',TIMEOUT:'TIMEOUT',ERROR:'ERROR',ZERO_FOUND:'ZERO_FOUND'});
function result(state, data={}){return {state, ...data};}
function classify(ok, tested=true){if(!tested)return STATES.NOT_TESTED;return ok?STATES.PASS:STATES.FAIL;}
function isNumericScore(v){return typeof v==='number'&&Number.isFinite(v);}
module.exports={STATES,result,classify,isNumericScore};

