# PrepMate ko AWS EC2 par deploy karna: Hinglish lab guide

Yeh guide sirf "yeh button dabao" wali list nahi hai. Har phase mein likha hai ki **kya seekhoge**, **kyun** kar rahe hain, console mein **kahan** jaana hai, uska **CLI** version kya hai, aur **kitna kharcha** hai. Upar se neeche order mein chalo. Har phase ke end mein "Check karo" wala step zaroor karo, taaki galti wahin pakdi jaaye.

> **Region:** poori guide Mumbai (`ap-south-1`) maan kar likhi hai. Console mein top-right par region hamesha check karte raho. Galat region mein bana resource "gayab" dikhta hai.

---

## Kya banayenge

```
Browser ──HTTPS──> Elastic IP ──> EC2 t3.small (Amazon Linux 2023)
                                   └─ docker compose
                                      ├─ web (Caddy): HTTPS certificate, frontend, /api → gateway
                                      ├─ gateway → auth, resume, interview, roadmap, billing
                                      └─ redis (sessions, disk par save)
                                  MongoDB Atlas (bahar) ← sirf Elastic IP ko allow
Secrets:  SSM Parameter Store → server par .env files (deploy/ec2/fetch-env.sh)
Login:    SSM Session Manager (browser mein terminal; port 22 band)
```

Repo mein iske liye yeh files hain:

| File | Kaam |
|---|---|
| `deploy/ec2/bootstrap.sh` | Naye server par Docker, compose, buildx, git aur 2 GB swap install karta hai. EC2 "User data" mein chalta hai. |
| `deploy/ec2/fetch-env.sh` | SSM Parameter Store se saari `.env` files banata hai. |
| `deploy/ec2/deploy.sh` | `git pull`, phir env files, phir ek-ek image build, phir `up -d`. Har update par yahi chalana hai. |
| `backend/docker-compose.prod.yml` | Production settings: restart, log limit, Redis persistence, lamba shutdown time, aur `web` service. |
| `deploy/ec2/Caddyfile`, `web.Dockerfile` | Frontend build aur HTTPS. |
| `deploy/ec2/chromium-seccomp.json` | PDF download ke Chromium sandbox ke liye Docker security profile. Details neeche Troubleshooting mein hain. |

## Kharcha (approx, Mumbai region)

Aapka account **15 July 2025 ke baad** bana hai, toh aap **Free plan** par ho. $100 sign-up credit milta hai, aur kuch activities complete karke $100 tak aur kama sakte ho. Yeh plan 6 mahine ya credits khatam hone tak chalta hai. Neeche wala kharcha **credits se katega**, card se nahi.

| Cheez | Lagbhag kharcha |
|---|---|
| EC2 `t3.small` (24×7) | ~$16/month |
| EBS 30 GB gp3 disk | ~$2.5/month |
| Public IPv4 (Elastic IP) | ~$3.6/month ($0.005/hour; har public IPv4 par charge lagta hai) |
| SSM Parameter Store (standard), Session Manager, IAM | Free |
| CloudWatch basic monitoring + 10 alarms, 100 GB data out | Free |
| **Total** | **~$22/month** |

Matlab sirf $100 credit ho toh lagbhag 4.5 mahine chalega. **$154 credit** ho toh poore 6 mahine (~$136) nikal jaate hain aur ~$18 bachta hai; tab limit credits nahi, plan ki 6 mahine wali date hogi. **Activities se credits badhao.** Billing console ke Free Tier page par list hai; EC2 instance launch karna aur AWS Budgets banana bhi usme aata hai (har activity ~$20). Isi guide mein aap dono kar loge.

> ⚠️ **Free plan ki sabse zaroori baat:** plan khatam hone par (6 mahine ya credits zero) account band ho jaata hai, jab tak aap **paid plan par upgrade** na karo. Billing console mein bachi hui date aur credits dekhte raho. App chalana hai toh time rehte upgrade karna.
>
> In cheezon se door raho, kyunki inka kharcha tezi se badhta hai: **NAT Gateway**, **Load Balancer**, bade instance types, aur doosre region mein bhool se chhoda hua instance.

---

## Phase 0: Account ki suraksha (15 min)

**Seekhoge:** root user vs IAM user, MFA, AWS Budgets.

Root user (jis email se account banaya) ke paas har cheez ki unlimited power hai. Uska password leak hua toh sab gaya. Isliye:

1. **Root par MFA lagao:** top-right mein account name → **Security credentials** → **Assign MFA device** → Authenticator app (Google Authenticator, Authy wagairah).
2. **Roz ke kaam ke liye IAM user banao:** IAM → **Users** → **Create user**, naam jaise `prepmate-admin`, "Provide user access to the AWS Management Console" tick karo. Permissions → **Attach policies directly** → `AdministratorAccess`. Is user par bhi MFA lagao. Iske baad root se logout karo aur roz yahi user use karo. (Aage ka level: IAM Identity Center. Abhi zaroori nahi.)
3. **Budget alert:** Billing and Cost Management → **Budgets** → **Create budget** → template **Monthly cost budget** → amount `$25` → apna email daalo. Normal kharcha ~$22/month hai, isliye $25 se upar gaya matlab kuch extra chal raha hai, aur mail aa jayega. (Isse kam amount rakhoge toh har mahine false alarm aayega.)

**Check karo:** naye IAM user se login karke top-right mein uska naam dikhe, aur Budgets list mein budget dikhe.

---

## Phase 1: Region aur Security Group (15 min)

**Seekhoge:** Region, VPC, subnet, Security Group (firewall).

- **Region:** Mumbai `ap-south-1` chuno. Pehle MongoDB Atlas mein dekho ki cluster kis region mein hai (Atlas → Database → cluster ke neeche likha hota hai, jaise "AWS / Mumbai (ap-south-1)"). Server aur database paas-paas honge toh har query tez chalegi.
- **VPC** aapka private network hai. Har region mein AWS ek **default VPC** pehle se deta hai, jiske subnets internet se jude hote hain. Hum wahi use karenge.
- **Security Group** instance ka firewall hai. Isme likhte ho ki kaunse port par kaun aa sakta hai.

**Banao:** EC2 → **Security Groups** → **Create security group**
- Name: `prepmate-web`, VPC: default
- Inbound rules:
  - HTTP, port 80, source `0.0.0.0/0` (aur `::/0` IPv6 ke liye). Let's Encrypt certificate lene ke liye aur http se https redirect ke liye.
  - HTTPS, port 443, source `0.0.0.0/0` (aur `::/0`). Asli website.
- **SSH (22) mat kholo.** Server mein Session Manager se jayenge, jo koi port nahi kholta. Hackers roz internet par port 22 scan karte hain.
- Outbound: default (all) rehne do. Server ko Atlas, Groq, Gemini, GitHub tak jaana hai.

CLI version (samajhne ke liye):
```bash
aws ec2 create-security-group --group-name prepmate-web --description "PrepMate web" --region ap-south-1
aws ec2 authorize-security-group-ingress --group-name prepmate-web --protocol tcp --port 443 --cidr 0.0.0.0/0 --region ap-south-1
```

---

## Phase 2: Server ke liye IAM role (15 min)

**Seekhoge:** IAM role vs user, instance profile, least privilege.

Server ko do cheezein chahiye: Session Manager se connect hone ki permission, aur SSM Parameter Store se secrets padhne ki permission. Server par **access keys kabhi mat rakho**. Uski jagah **role** do, jiske temporary credentials AWS khud rotate karta hai.

IAM → **Roles** → **Create role**
1. Trusted entity: **AWS service** → **EC2**.
2. Permission: `AmazonSSMManagedInstanceCore` (Session Manager ke liye).
3. Name: `prepmate-ec2` → Create.
4. Role kholo → **Add permissions** → **Create inline policy** → JSON tab. `<ACCOUNT_ID>` ki jagah apna 12 digit account ID daalo (top-right menu mein dikhta hai):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadPrepMateParameters",
      "Effect": "Allow",
      "Action": "ssm:GetParametersByPath",
      "Resource": "arn:aws:ssm:ap-south-1:<ACCOUNT_ID>:parameter/prepmate/prod/*"
    },
    {
      "Sid": "DecryptThemThroughSSMOnly",
      "Effect": "Allow",
      "Action": "kms:Decrypt",
      "Resource": "*",
      "Condition": { "StringEquals": { "kms:ViaService": "ssm.ap-south-1.amazonaws.com" } }
    }
  ]
}
```
Policy name: `read-prepmate-parameters`.

**Least privilege** ka matlab: server sirf `/prepmate/prod/` ke andar ke parameters padh sakta hai, aur kuch nahi. Server hack bhi ho jaye toh baaki account safe rahega.

---

## Phase 3: EC2 instance launch (20 min)

**Seekhoge:** AMI, instance type, burstable CPU credits, EBS, user data, IMDSv2, Elastic IP.

EC2 → **Launch instance**:

| Setting | Value | Kyun |
|---|---|---|
| Name | `prepmate` | |
| AMI | **Amazon Linux 2023** (64-bit x86), "Free tier eligible" | AWS ka apna Linux. Isme SSM agent aur AWS CLI pehle se hote hain. |
| Instance type | **t3.small** (2 vCPU, 2 GB) | 6 Node services, Redis aur Chromium ke liye 1 GB (`t3.micro`) kam padta hai. |
| Key pair | **Proceed without a key pair** | SSH use hi nahi karenge, Session Manager use karenge. |
| Network | default VPC, **Auto-assign public IP: Enable**, security group **prepmate-web** | |
| Storage | **30 GiB gp3** | Docker images aur build cache ke liye. |
| Advanced → IAM instance profile | **prepmate-ec2** | Phase 2 wala role. |
| Advanced → Credit specification | **Standard** | Neeche note padho. |
| Advanced → Metadata version | **V2 only (token required)** | IMDSv2 zyada secure hai. |
| Advanced → User data | `deploy/ec2/bootstrap.sh` ka **poora content** paste karo | Pehle boot par Docker wagairah khud install ho jayega. |

> **Credit specification kya hai:** `t3` "burstable" instance hai. Normal load par CPU ka ek hissa (baseline) milta hai, aur zaroorat par "credits" kharch karke 100% tak burst kar sakta hai. **Unlimited** mode mein credits khatam hone par bhi burst chalta rehta hai aur **extra paise** lagte hain. **Standard** mode mein CPU baseline par dheema ho jaata hai, lekin extra bill nahi aata. Learning ke liye Standard hi sahi hai.

**Elastic IP** (fixed address): EC2 → **Elastic IPs** → **Allocate Elastic IP address** → Allocate. Phir **Actions → Associate** → instance `prepmate`. Normal public IP har stop/start par badal jaata hai, Elastic IP nahi badalta. DuckDNS aur Atlas dono mein yahi IP daalenge.

**Check karo (5–10 minute baad):** instance select karo → **Connect** → **Session Manager** tab → Connect. Browser mein terminal khulega:
```bash
sudo tail -30 /var/log/cloud-init-output.log   # bootstrap ka output, end mein "== Done" dikhna chahiye
sudo su - ec2-user                              # ab se hamesha is user mein kaam karna
docker compose version && free -h               # compose version dikhe, aur Swap: 2.0Gi
```
Connect button disabled hai toh 2–3 minute ruko. Phir bhi na chale toh check karo ki role `prepmate-ec2` attach hai aur public IP mila hai.

---

## Phase 4: Domain, Firebase aur Atlas (15 min)

**Seekhoge:** DNS A record, allowlists.

1. **DuckDNS:** [duckdns.org](https://www.duckdns.org) par GitHub ya Google se login karo → subdomain banao (jaise `prepmate`) → **current ip** mein apna **Elastic IP** daalo → update ip.
   Check (laptop PowerShell): `nslookup prepmate.duckdns.org` wahi IP dikhana chahiye.
2. **Firebase:** Firebase console → **Authentication** → **Settings** → **Authorized domains** → **Add domain** → `prepmate.duckdns.org`. Yeh nahi kiya toh Google sign-in `auth/unauthorized-domain` error dega.
3. **MongoDB Atlas:**
   - **Network Access** → **Add IP Address** → `<Elastic IP>/32`, comment `prepmate-ec2`.
   - **Prod ke liye alag database:** connection string mein `.mongodb.net/` ke baad jo naam hai (`...mongodb.net/<naam>?...`), wahi database hai. Local e2e tests apne database mein data daalte hain, isliye prod ke liye alag naam rakho, jaise `prepmate`. Yeh URL Phase 5 mein kaam aayega.
   - Behtar hai ki **Database Access** mein prod ke liye alag DB user bhi banao, strong password ke saath.

---

## Phase 5: Secrets, SSM Parameter Store mein (20 min)

**Seekhoge:** Parameter Store, SecureString, KMS (encryption).

Secrets code mein ya git mein kabhi nahi jaate. Unhe **Parameter Store** mein rakhenge. `SecureString` values KMS key se encrypted rehti hain, aur server apne role se unhe padhta hai (`deploy/ec2/fetch-env.sh`).

Systems Manager → **Parameter Store** → **Create parameter** (Tier: **Standard**, jo free hai):

| Name | Type | Value kahan se |
|---|---|---|
| `/prepmate/prod/compose/DOMAIN` | String | `prepmate.duckdns.org` |
| `/prepmate/prod/compose/INTERNAL_API_SECRET` | SecureString | **Naya banao:** `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `/prepmate/prod/compose/VITE_FIREBASE_APIKEY` | String | `frontend/.env` wala `VITE_FIREBASE_APIKEY` (public key hai) |
| `/prepmate/prod/compose/VITE_RAZORPAY_KEY_ID` | String | Razorpay **test** key id (`rzp_test_...`) |
| `/prepmate/prod/common/MONGODB_URL` | SecureString | Phase 4 wala **prod** database URL |
| `/prepmate/prod/ai/GROQ_API_KEY` | SecureString | Groq key |
| `/prepmate/prod/ai/GEMINI_API_KEY` | SecureString | Gemini/Google key (fallback, optional) |
| `/prepmate/prod/auth/FIREBASE_SERVICE_ACCOUNT` | SecureString | Service account JSON, **base64 mein** (neeche command hai) |
| `/prepmate/prod/billing/RAZORPAY_KEY_ID` | SecureString | Razorpay test key id |
| `/prepmate/prod/billing/RAZORPAY_KEY_SECRET` | SecureString | Razorpay test key secret |
| `/prepmate/prod/roadmap/YOUTUBE_API_KEY` | SecureString | Optional |

Firebase JSON ko base64 banana (laptop PowerShell, repo folder mein). Yeh clipboard mein copy ho jayega:
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("backend\services\auth\serviceAccountKey.json")) | Set-Clipboard
```

Rules:
- Naam ka last hissa exact environment variable ka naam hona chahiye (CAPITAL, underscore).
- Value ek hi line mein ho aur usme `'` (single quote) na ho. Script aisi value ko reject kar deti hai.
- Standard tier mein ek value max 4 KB ki ho sakti hai.

Kaunsi file ko kya milta hai: `compose` wale → `backend/.env`; `common` → saari services; `ai` → resume, interview, roadmap; aur `auth`, `billing`, `roadmap` wale → sirf wahi service. Bina secret wali settings (NODE_ENV, cookie flags, URLs) `backend/docker-compose.prod.yml` mein hain.

> **Razorpay:** pehle **test keys** se deploy karo. Live mode ke liye Razorpay website verify karta hai aur Terms, Privacy, Refund aur Contact pages maangta hai, jo app mein abhi nahi hain. Woh alag kaam hai. Live par jaate waqt dashboard mein **payment auto-capture** zaroor on karna.

CLI version (value shell history mein chali jaati hai, isliye secrets ke liye console behtar hai):
```bash
aws ssm put-parameter --name /prepmate/prod/compose/DOMAIN --type String --value prepmate.duckdns.org --region ap-south-1
```

---

## Phase 6: Code ko GitHub se server tak (15 min)

**Seekhoge:** private repo, deploy key (read-only SSH key).

1. **Private repo pehle se hai:** `https://github.com/RohitMaurya139/PrepMate` (`origin`). Naya repo mat banao. Bas laptop par latest code push hona chahiye:
   ```bash
   git push origin main
   ```
2. **Server par deploy key** (Session Manager, `ec2-user` ke roop mein):
   ```bash
   ssh-keygen -t ed25519 -C prepmate-ec2 -f ~/.ssh/id_ed25519 -N ""
   cat ~/.ssh/id_ed25519.pub
   ```
   Yeh public key GitHub repo → **Settings** → **Deploy keys** → **Add deploy key** mein paste karo. **"Allow write access" tick mat karna.** Server ko sirf code padhna hai.
3. **Clone:**
   ```bash
   ssh -T git@github.com          # pehli baar "yes" likho; "successfully authenticated" aana chahiye
   git clone git@github.com:RohitMaurya139/PrepMate.git ~/prepmate
   ```

---

## Phase 7: Deploy! (30–40 min, zyada time pehli build mein lagta hai)

```bash
cd ~/prepmate
bash deploy/ec2/deploy.sh
```
Yeh script yeh karti hai:
1. `git pull`
2. SSM se `.env` files. Output mein har file ke variable **naam** dikhenge, values nahi. Check karo ki koi zaroori naam missing na ho.
3. Saat images ek-ek karke build karti hai. Pehli baar 2 GB RAM par 20–30 minute lag sakte hain, khaaskar resume image (Chromium) mein.
4. `up -d`, aur end mein `docker compose ps`.

**Certificate dekho:**
```bash
cd ~/prepmate/backend
alias dc='docker compose -f docker-compose.yml -f docker-compose.prod.yml'
dc logs web | grep -i certificate     # "certificate obtained successfully" aana chahiye
```

**Resume library migration (sirf pehli baar).** Ek temporary Node container mein chalegi. Yeh idempotent hai, dobara chalane mein bhi koi nuksaan nahi:
```bash
cd ~/prepmate/backend
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/app -w /app node:22-alpine \
  sh -c "npm ci --no-audit --no-fund && node scripts/migrate-resume-library.mjs"
```

**Check karo, website par:**
- [ ] `https://prepmate.duckdns.org` khule, aur browser mein lock icon ho (valid certificate).
- [ ] Google se sign in ho jaaye.
- [ ] Resume upload aur analysis chale.
- [ ] Mock interview ka ek sawaal-jawab chale (mic permission maangega; yeh HTTPS par hi chalta hai).
- [ ] Roadmap bane. Yeh lamba request hai. ALB hota toh 60 second par kaat deta, yahan nahi katega.
- [ ] Resume builder mein **Download PDF** chale. Na chale toh Troubleshooting dekho.
- [ ] Billing mein **test payment** (Razorpay test card) se coins badhein.
- [ ] **Reboot test:** EC2 → Instance state → **Reboot**. 2–3 minute baad site wapas aaye aur aap **logged-in hi raho**, kyunki Redis ab disk par save hota hai.

---

## Phase 8: Monitoring aur roz ke kaam

**Seekhoge:** CloudWatch alarms, logs, update aur rollback.

Server par kaam ke commands (`cd ~/prepmate/backend` aur upar wala `alias dc` lagake):

| Kaam | Command |
|---|---|
| Kaun chal raha hai | `dc ps` |
| Kisi service ke logs | `dc logs -f --tail 100 resume` |
| RAM/CPU kaun kha raha hai | `docker stats --no-stream` |
| Disk aur RAM | `df -h /` aur `free -h` |
| Ek service restart | `dc restart roadmap` |

- **Naya code deploy karna:** laptop par commit karke `git push`, phir server par `bash ~/prepmate/deploy/ec2/deploy.sh`.
- **Secret badalna:** Parameter Store mein value edit karo, phir `deploy.sh` chalao. Env badli hui containers compose khud dobara bana deta hai.
- **Rollback:** laptop par `git revert <commit>` karke push karo, phir `deploy.sh`. Server par haath se code mat badlo, warna `git pull --ff-only` ruk jayega.
- **Auto-recovery alarm (free):** EC2 → instance → **Status checks** tab → **Actions → Create status check alarm** → "Alarm action: **Recover**" (ya Reboot) → email notification. Hardware kharab hua toh AWS instance ko khud theek jagah shift kar dega.
- Budgets email aur Billing → Free Tier page hafte mein ek baar dekhna.

---

## Troubleshooting

| Dikkat | Kya dekho |
|---|---|
| Site nahi khulti, ya certificate error | DuckDNS mein IP sahi hai? Security group mein 80/443 open hai? `dc logs web` padho. Let's Encrypt ki rate limit hoti hai, toh baar-baar restart mat karo. |
| `/api` par 502 | `dc ps` mein gateway ya koi service restart ho rahi hai? `dc logs gateway`. |
| Koi service baar-baar restart | `dc logs <service>`. "Missing required environment variable" aaye toh Parameter Store mein woh naam missing hai. |
| MongoDB `ServerSelectionError` / TLS "alert number 80" | Atlas Network Access mein Elastic IP nahi hai. |
| Google sign-in `auth/unauthorized-domain` | Firebase Authorized domains (Phase 4). |
| `fetch-env.sh`: AccessDenied | Role `prepmate-ec2` ki inline policy, account ID, region, aur parameter path mein typo check karo. |
| Build beech mein "Killed" | RAM khatam hui. `free -h` se swap check karo; `deploy.sh` dobara chalao, build cache se aage badhega. |
| **PDF download 503** | `dc logs resume` mein Chromium launch error dekho. |

**PDF / Chromium sandbox ke baare mein:** PDF headless Chromium banata hai, aur uska sandbox Linux "user namespaces" se chalta hai. Docker ka default security profile (seccomp) yeh namespaces block karta hai. Isliye `deploy/ec2/chromium-seccomp.json` hai: yeh Docker ka **wahi default profile** hai (moby/profiles commit `65adc7e`, 2026-08-25) jisme sirf `clone` ka namespace filter hataya gaya hai aur `unshare` aur `setns` allow kiye gaye hain. Phir bhi sandbox na chale toh Parameter Store mein `/prepmate/prod/resume/PDF_CHROMIUM_SANDBOX` = `false` daal kar `deploy.sh` chalao. Renderer mein JavaScript off aur network block tab bhi rahega. Yeh fallback hai, pehli choice nahi.

---

## Sab kuch band karna (kharcha rokna)

Seekhne ke baad band karna ho toh:
1. EC2 → instance → **Terminate** (disk bhi delete ho jaati hai).
2. EC2 → **Elastic IPs** → **Release**. **Bhoolna mat**: bina instance ke padi Elastic IP ka bhi charge lagta hai.
3. Parameter Store ke parameters aur IAM role delete kar sakte ho (inka kharcha nahi hai).

---

## Is lab mein kya seekha

| AWS service | Kya seekha |
|---|---|
| IAM | Root vs user, MFA, role vs access keys, least-privilege policy |
| Billing / Budgets | Free plan credits, budget alerts |
| VPC / Security Group | Region, default VPC, firewall rules, port 22 band rakhna |
| EC2 | AMI, instance type, burstable credits, EBS, user data, IMDSv2, Elastic IP |
| Systems Manager | Session Manager (bina SSH ke shell), Parameter Store + KMS encryption |
| CloudWatch | Status check alarm, auto-recovery |

Agle kadam (jab app chal jaye): GitHub Actions se automatic deploy, CloudWatch Logs agent, asli domain aur Route 53, aur traffic badhne par ECS/Fargate. Us waqt ALB aur Service Connect ke timeouts yaad rakhna (README: "Deploying to AWS").
