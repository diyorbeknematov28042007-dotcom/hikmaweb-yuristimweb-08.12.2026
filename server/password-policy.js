// Local minimum-strength denylist, NOT a breached-password database.
// No network requests, password logging, normalization of stored passwords or changes to login.
const common=new Set(['password','password1','password123','password1234','qwerty123','qwerty12345','qwertyuiop','12345678','123456789','1234567890','87654321','987654321','11111111','00000000','abcdefgh','abcdefghi','abc12345','admin123','admin1234','parol123','parol1234','yuristim','yuristim123','iloveyou','letmein123','welcome123','123123123']);
export function weakNewPassword(value,username=''){
 if(typeof value!=='string')return true;
 const s=value.normalize('NFKC').trim().toLowerCase();
 if(s.length<8||common.has(s)||/^(.)\1+$/u.test(s))return true;
 const u=typeof username==='string'?username.trim().toLowerCase():'';
 if(u.length>=8&&s===u)return true;
 // Reject only entire passwords composed of short repeated patterns.
 for(let n=1;n<=3;n++)if(s.length%n===0&&s.slice(0,n).repeat(s.length/n)===s)return true;
 return false;
}
