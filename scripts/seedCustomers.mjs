import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const [
  { default: mongoose },
  { default: connectDB },
  { default: Box },
  { default: Company },
  { default: Customer },
  { default: Package },
  { default: SubLocality },
] = await Promise.all([
  import("mongoose"),
  import("../lib/connectDB.js"),
  import("../models/Box.js"),
  import("../models/Company.js"),
  import("../models/Customer.js"),
  import("../models/Package.js"),
  import("../models/SubLocality.js"),
]);

const RAW_TSV = `
3348	max571st	ASAD	R-57 1st, BLOCK 15A	03122783993 - 0	Internet	04/Apr/2026	0 - 1500(17MB)	Active
3401	max294ground	ARIF	R-287 Ground, BLOCK 15A	03002616401 - 0	Internet	10/Dec/2023	0 - 1800(22MB)	Active
3481	max9	FARAZ	R-9 1st, BLOCK 15A	03002206935 - 03353381718	Internet	05/Dec/2023	0 - 1400(17MB)	Active
3482	max10	UMAIS	R-10 1st, BLOCK 15A	03042353789 - 0	Internet	05/Dec/2023	0 - 1200(9MB)	Active
3486	max21	NADEEM	R-21 1st, BLOCK 15A	03447922033 - 03333358533	Internet	23/Dec/2023	0 - 3500(34MB)	Active
3493	max301st	HUMAYUN	R-30 1st, BLOCK 15A	03018597978 - 03342828979	Internet	10/Dec/2023	0 - 1400(17MB)	Active
3496	max372nd	AZEEM	R-37 2nd Front, BLOCK 15A	03361221750 - 0	Internet	10/Dec/2023	0 - 1300(17MB)	Active
3500	max391st	ALI	R-39 1st, BLOCK 15A	03171100026 - 0	Internet	15/Dec/2023	0 - 2000(27MB)	Active
3501	max40	KHURRAM	R-40 Ground, BLOCK 15A	03332645031 - 03162257596	Internet	10/Dec/2023	0 - 1200(17MB)	Active
3502	max42g	ARSALAN	R-42 Ground, BLOCK 15A	03062006982 - 0	Internet	07/Dec/2023	0 - 1800(22MB)	Active
3503	max421st	MAXNET USER	R-42 1st, BLOCK 15A	03008204963 - 03442540548	Internet	07/Dec/2023	0 - 1800(22MB)	Active
3506	max431st	MUBASHIR	R-43 1st, BLOCK 15A	03212358860 - 0	Internet	05/Dec/2023	0 - 1200(12MB)	Active
3508	max51s	RAHIM	R-51 Shop # 3, BLOCK 15A	03044440750 - 00000000000	Internet	05/Dec/2023	0 - 800(9MB)	Active
3510	max317	ADEEL	R-317 2nd, BLOCK 15A	03002770602 - 03138445719	Internet	20/Dec/2023	0 - 1300(12MB)	Active
3512	max572nd	AZEEM	R-57 2nd, BLOCK 15A	03432070351 - 03463108471	Internet	10/Dec/2023	0 - 1200(12MB)	Active
3513	max58g	FEROZ	R-58 Ground, BLOCK 15A	03182726896 - 03218579980	Internet	05/Dec/2023	0 - 1200(12MB)	Active
3514	max581st	Mustafa	R-58 1st, BLOCK 15A	03142142755 - 0	Internet	05/Dec/2023	0 - 1200(12MB)	Active
3515	max582nd	MAXNET USER	R-58 2nd , BLOCK 15A	03323294649 - 0	Internet	05/Dec/2023	0 - 1500(17MB)	Active
3516	max583rd	HAMZA	R-57/58 3rd floor, BLOCK 15A	03360243703 - 03212574233	Internet	10/Dec/2023	0 - 1800(22MB)	Active
3520	max64g	FARHAN	R-64 Ground, BLOCK 15A	03332227950 - 0	Internet	05/Dec/2023	0 - 1200(12MB)	Active
3524	max662nd	HARIS	R-66 2nd, BLOCK 15A	03112520345 - 03332313029	Internet	10/Dec/2023	0 - 1500(22MB)	Active
3525	max691st	ANAS	R-69 1st , BLOCK 15A	03132326236 - 0312236960	Internet	10/Dec/2023	0 - 1200(9MB)	Active
3528	max702nd	MUZAMMIL	R-70 2nd, BLOCK 15A	03362586546 - 00000000000	Internet	10/Dec/2023	0 - 1300(17MB)	Active
3531	max75	ZAHID	R-75 1st, BLOCK 15A	03232162663 - 03333981904	Internet	10/Dec/2023	0 - 1300(17MB)	Active
3532	max76	BABAR	R-76 1st, BLOCK 15A	03002301423 - 03112499762	Internet	05/Dec/2023	0 - 1600(17MB)	Active
3534	max83	SAQIB	R-83 1st, BLOCK 15A	03327891243 - 00000000000	Internet	15/Dec/2023	0 - 1500(17MB)	Active
3538	max89	AZMAT	R-89 1st, BLOCK 15A	03353291146 - 0	Internet	10/Dec/2023	0 - 1200(12MB)	Active
3540	max93	SAAD	R-93 Ground, BLOCK 15A	03322319086 - 0	Internet	25/Dec/2023	0 - 1200(12MB)	Active
3545	max1012nd	BASIT	R-101 2nd Front, BLOCK 15A	03432892531 - 00000000000	Internet	07/Dec/2023	0 - 1800(12MB)	Active
3547	max104g	FURQAN	R-104 Ground, BLOCK 15A	03353458066 - 0	Internet	30/Dec/2023	0 - 1200(12MB)	Active
3548	max1042nd	SAEED	R-104 2nd, BLOCK 15A	03352691719 - 03327819563	Internet	05/Dec/2023	0 - 1300(17MB)	Active
3550	max108	ZOHAIB	R-108 1st, BLOCK 15A	03411005111 - 0	Internet	07/Dec/2023	0 - 1300(17MB)	Active
3552	max1121st	AHSAN	R-112, BLOCK 15A	03222847652 - 03322615580	Internet	07/Dec/2023	0 - 1800(12MB)	Active
3555	max133	FAYYAZ	R-133 Ground, BLOCK 15A	03332283659 - 03322572467	Internet	02/Dec/2023	0 - 1600(17MB)	Active
3556	max1341st	BILAL	R-134 1st , BLOCK 15A	03212180951 - 0	Internet	05/Dec/2023	0 - 1200(12MB)	Not Active
3558	max1353rd	SALEEM	R-135 3rd, BLOCK 15A	03333245341 - 00000000000	Internet	05/Dec/2023	0 - 800(12MB)	Active
3562	max143	ANAS	R-143 Ground, BLOCK 15A	03313561082 - 00000000001	Internet	05/Dec/2023	0 - 1300(12MB)	Active
3563	max1472nd	AHSAN	R-147 2nd, BLOCK 15A	03042464392 - 00000000000	Internet	13/Dec/2023	0 - 1500(17MB)	Active
3566	max149	NASEEM	R-149 2nd, BLOCK 15A	03322825891 - 0	Internet	20/Dec/2023	0 - 1500(17MB)	Active
3568	max152	DANISH	R-152 3rd, BLOCK 15A	03171077578 - 03122666428	Internet	15/Dec/2023	0 - 1100(12MB)	Active
3569	max153	SAMAD	R-153 Ground, BLOCK 15A	03175878264 - 0	Internet	22/Dec/2023	0 - 1300(12MB)	Active
3572	max157	MAXNET USER	R-157 2nd, BLOCK 15A	03212787868 - 03160007161	Internet	05/Dec/2023	0 - 1300(12MB)	Active
3574	max167	ZEESHAN	R-167 2nd, BLOCK 15A	03332266140 - 00000000000	Internet	05/Dec/2023	0 - 1000(12MB)	Active
3581	max165	MOAZZAM	R-165 1st, BLOCK 15A	03128674949 - 03145905137	Internet	15/Dec/2023	0 - 1500(22MB)	Active
3583	max168g	MAXNET USER	R-168 Ground, BLOCK 15A	03051287539 - 00000000001	Internet	05/Dec/2023	0 - 1000(9MB)	Active
3585	max172	TARIQ	R-172 1st, BLOCK 15A	03452494489 - 00000000000	Internet	05/Dec/2023	0 - 2500(34MB)	Active
3592	max1941st	MAXNET USER	R-194, BLOCK 15A	03311480914 - 00000000000	Internet	10/Dec/2023	0 - 1300(12MB)	Active
3594	max198	NABEEL	R-198 2nd, BLOCK 15A	03122713785 - 0	Internet	20/Dec/2023	0 - 1200(12MB)	Active
3595	max1971st	HASEEB	R-197 1st, BLOCK 15A	03181026325 - 0	Internet	10/Dec/2023	0 - 1100(9MB)	Active
3598	max200s	S AND S CATERING	R-200 Shop, BLOCK 15A	03312539825 - 0	Internet	25/Dec/2023	0 - 1200(12MB)	Not Active
3599	max2001st	IMRAN	R-200 1st, BLOCK 15A	03003024808 - 03132132350	Internet	10/Dec/2023	0 - 1300(17MB)	Active
3612	max13671st	MAXNET USER	R-1367 1st, BLOCK 15A	03320361639 - 00000000000	Internet	20/Jan/2024	0 - 1000(9MB)	Active
3613	max13673rd	MAXNET USER	R-1367 3rd, BLOCK 15A	03333366280 - 0	Internet	20/Jan/2024	0 - 1400(17MB)	Active
3615	max1369g	ZAID	R-1369 Ground, BLOCK 15A	03122676900 - 0	Internet	05/Dec/2023	0 - 1000(9MB)	Active
3623	max101g	AMIR	R-101 Ground, BLOCK 15A	03370384830 - 0	Internet	06/Jan/2024	0 - 1100(12MB)	Active
3626	maxls84th	MAXNET USER	LS-8 4th, BLOCK 15A	03323367654 - 0	Internet	06/Jan/2024	0 - 1000(9MB)	Active
3630	max1973rd	MAXNET USER	R-197 3rd, BLOCK 15A	03132429305 - 0	Internet	10/Jan/2024	0 - 1500(17MB)	Active
3632	max219	ASIF	R-219 2nd, BLOCK 15A	03218915655 - 0	Internet	10/Jan/2024	0 - 1200(12MB)	Active
3633	max220	MAXNET USER	R-220 3rd, BLOCK 15A	03162533906 - 03012756679	Internet	10/Jan/2024	0 - 1200(12MB)	Active
3635	max224	MOHSIN	R-224, BLOCK 15A	03156531186 - 03009282577	Internet	10/Jan/2024	0 - 1600(17MB)	Active
3636	max2251st	HASHIR	R-225 1st back, BLOCK 15A	03150112517 - 0	Internet	10/Jan/2024	0 - 1100(9MB)	Active
3638	max227	KHALID	R-227 2nd, BLOCK 15A	03212107485 - 0	Internet	15/Jan/2024	0 - 1100(9MB)	Active
3639	max2301st	BILAL	R-230 1st, BLOCK 15A	03118970173 - 0	Internet	15/Jan/2024	0 - 1100(12MB)	Active
3642	max231	FARAZ	R-231 2nd, BLOCK 15A	03002576705 - 0	Internet	08/Jan/2024	0 - 1400(12MB)	Active
3643	max232g	SARWAR	R-232 Ground , BLOCK 15A	03332259866 - 0	Internet	10/Jan/2024	0 - 1500(17MB)	Active
3645	max233	SUMERA	R-233 ground, BLOCK 15A	03008210486 - 03322300969	Internet	10/Jan/2024	0 - 700(9MB)	Active
3646	max234	MAXNET USER	R-234 Ground, BLOCK 15A	03002416817 -	Internet	05/Jan/2024	0 - 1600(17MB)	Active
3650	max246g	MEHMOODA	R-246 Ground, BLOCK 15A	03407111659 - 0	Internet	16/Jan/2024	0 - 800(9MB)	Active
3653	max250	REHAN	R-250 1st, BLOCK 15A	03362390489 -	Internet	20/Jan/2024	0 - 1200(12MB)	Active
3655	max252g	MINHAJ	R-252 Ground, BLOCK 15A	03332249881 - 03232233970	Internet	05/Jan/2024	0 - 1200(9MB)	Active
3660	max2552nd	AZHAR	R-255 2nd, BLOCK 15A	03343079102 - 0	Internet	10/Jan/2024	0 - 1200(12MB)	Active
3661	max315	IMRAN	R-315 Ground, BLOCK 15A	03331370764 - 03142552869	Internet	05/Jan/2024	0 - 1200(12MB)	Active
3679	max261	KAMRAN	R-261, BLOCK 15A	03009227151 - 0	Internet	10/Jan/2024	0 - 1100(9MB)	Active
3681	max268	KHURAM	R-268 Ground, BLOCK 15A	03340386914 -	Internet	10/Jan/2024	0 - 1000(9MB)	Active
3682	max2701st	AZHAR	R-270 1st, BLOCK 15A	03222533410 - 0	Internet	10/Jan/2024	0 - 1100(12MB)	Active
3683	max270g	MAXNET USER	R-270 Ground, BLOCK 15A	03171232492 -	Internet	10/Jan/2024	0 - 1100(12MB)	Active
3684	max275	SALEEM	R-275 2nd, BLOCK 15A	03342942116 -	Internet	10/Jan/2024	0 - 1000(12MB)	Active
3686	max280	ASIF	R-280 Ground, BLOCK 15A	03008935796 - 0	Internet	10/Jan/2024	0 - 1000(9MB)	Active
3687	max283	MAXNET USER	R-283 , BLOCK 15A	03362013260 - 03213745170	Internet	10/Jan/2024	0 - 1750(22MB)	Active
3690	max289	NASIR	R-289 1st, BLOCK 15A	03222003236 - 0	Internet	05/Jan/2024	0 - 1200(12MB)	Active
3691	max291	SALMAN	R-291 3rd, BLOCK 15A	03310201006 - 03333080693	Internet	12/Jan/2024	0 - 1700(17MB)	Active
3693	max267g	SIBGHAT	R-267 Ground, BLOCK 15A	03351304390 - 00000000000	Internet	10/Jan/2024	0 - 1300(12MB)	Active
3694	max295	MISBAH	R-295 Ground, BLOCK 15A	03324657736 - 03350883265	Internet	05/Jan/2024	0 - 1500(17MB)	Active
3700	max309	MAXNET USER	R-309 1st, BLOCK 15A	03178862242 - 00000000000	Internet	10/Jan/2024	0 - 1200(17MB)	Active
3706	max325	REHAN	R-325 1st, BLOCK 15A	03142500346 -	Internet	15/Jan/2024	0 - 1500(17MB)	Active
3707	max3282nd	MAXNET USER	R-328 2nd, BLOCK 15A	03162739543 - 03212702638	Internet	08/Jan/2024	0 - 1000(9MB)	Active
3712	max3351st	SUMAIRA	R-335 1st, BLOCK 15A	03243336277 - 00000000000	Internet	25/Jan/2024	0 - 500(9MB)	Active
3713	max335g	MAXNET USER	R-335 Ground, BLOCK 15A	03022827915 - 00000000000	Internet	25/Jan/2024	0 - 1000(9MB)	Active
3715	max341g	ZUHAIB	R-341 Ground, BLOCK 15A	03302936531 - 00000000000	Internet	20/Jan/2024	0 - 3200(52MB)	Active
3717	max343	WASAY	R-343 !st, BLOCK 15A	03128814929 - 03212601349	Internet	20/Jan/2024	0 - 1000(12MB)	Active
3718	max3442nd	MUDASSIR	R-344 2nd, BLOCK 15A	03221300567 - 0	Internet	20/Jan/2024	0 - 1200(12MB)	Active
3719	max347g	ASHAD	R-347 Ground, BLOCK 15A	03433096072 - 0	Internet	20/Jan/2024	0 - 1000(9MB)	Active
3722	max349	RAJA	R-349 3rd, BLOCK 15A	03333350896 - 00000000000	Internet	06/Jan/2024	0 - 850(9MB)	Active
3724	max3511st	FAISAL	R-351 1st, BLOCK 15A	03181285239 - 03111814629	Internet	20/Jan/2024	0 - 1400(17MB)	Active
3725	max3512nd	MAXNET USER	R-351 2nd, BLOCK 15A	03002345420 - 03442200873	Internet	20/Jan/2024	0 - 1400(17MB)	Active
3730	max158	ZEESHAN	R-158 1st, BLOCK 15A	03332266140 - 00000000000	Internet	09/Jan/2024	0 - 1000(12MB)	Active
3732	max3771st	TAIMOOR	R-377 1st, BLOCK 15A	03338270978 - 03002613717	Internet	09/Jan/2024	0 - 1700(22MB)	Active
3734	max355s	ALLAH WALA BIRYANI	R-355 Shop, BLOCK 15A	03007885701 - 03323113814	Internet	10/Jan/2024	0 - 1800(22MB)	Active
3737	max372bata	HAMZA	R-372 Bata, BLOCK 15A	03312670019 - 00000000000	Internet	10/Jan/2024	0 - 2000(17MB)	Active
3739	max393g	HAMZA	R-393 Ground, BLOCK 15A	03232743666 - 00000000000	Internet	10/Jan/2024	0 - 1000(12MB)	Active
3740	max3933rd	YOUSUF	R-393 3rd, BLOCK 15A	03122643422 - 03152166068	Internet	10/Jan/2024	0 - 1600(22MB)	Active
3741	max422	ARIF	R-422 1st, BLOCK 15A	03323769230 - 0	Internet	10/Jan/2024	0 - 1100(12MB)	Active
3779	max414	IRSHAD	R-414 1st, BLOCK 15A	03333697661 - 0	Internet	11/Jan/2024	0 - 2200(27MB)	Active
3799	max2213rd	SOHAIL	R-221 3rd, BLOCK 15A	03200217378 - 0	Internet	12/Jan/2024	0 - 1200(17MB)	Active
3803	max4262nd	USAMA	R-426 2nd, BLOCK 15A	03350222594 - 00000000000	Internet	26/Jan/2024	0 - 1400(17MB)	Active
3804	max423g	MAXNET USER	R-423 Ground, BLOCK 15A	03132613577 - 0	Internet	05/Jan/2024	0 - 1200(12MB)	Active
3806	max421g	SADIQ	R-421 Ground, BLOCK 15A	03181211186 - 0	Internet	17/Jan/2024	0 - 1400(17MB)	Active
3808	max4212nd	MAXNET USER	R-421 2nd, BLOCK 15A	03341275256 - 0	Internet	10/Jan/2024	0 - 800(9MB)	Active
3809	max405	MAXNET USER	R-405, BLOCK 15A	03302564450 - 00000000000	Internet	12/Jan/2024	0 - 1200(12MB)	Active
3810	max3911st	ABEER	R-391 1st, BLOCK 15A	03217248918 - 0	Internet	20/Mar/2024	0 - 800(9MB)	Active
3811	max380	NADEEM	R-380 Ground, BLOCK 15A	03322258393 - 0	Internet	15/Jan/2024	0 - 1300(12MB)	Active
3812	max402	USMAN	R-402 Ground, BLOCK 15A	03312719804 - 0	Internet	10/Jan/2024	0 - 1300(12MB)	Active
3814	max362s	DEHLI ISLAM	R-362 Shop, BLOCK 15A	03232162663 - 0	Internet	10/Jan/2024	0 - 1200(12MB)	Active
3815	max2223rd	SHAKEEL	R-222 3rd, BLOCK 15A	03172374086 - 03196582152	Internet	12/Jan/2024	0 - 1100(9MB)	Active
3824	max3551st	ADIL	R-355 1st, BLOCK 15A	03212677492 - 00000000000	Internet	10/Jan/2024	0 - 1200(12MB)	Active
3826	max3553rd	IMRAN	R-355 3rd, BLOCK 15A	03343211997 - 00000000000	Internet	10/Jan/2024	0 - 1200(12MB)	Active
3830	max367s	MASTER BIRYANI	R-367 Shop, BLOCK 15A	03256013550 - 0	Internet	25/Jan/2024	0 - 1100(12MB)	Not Active
3832	max372one	ONE VISION	R-372 Shop ONE VISION, BLOCK 15A	03009293473 - 0	Internet	25/Jan/2024	0 - 1500(17MB)	Active
3835	max3722nd	AMIR	R-372 2nd, BLOCK 15A	03022239824 - 0	Internet	11/Jan/2024	0 - 1300(12MB)	Active
3840	max375b	ALI	R-375 Back, BLOCK 15A	03452750513 - 0	Internet	11/Jan/2024	0 - 1000(9MB)	Active
3845	max3854th	MAXNET USER	R-385 4th, BLOCK 15A	03212210177 - 00000000000	Internet	05/Jan/2024	0 - 1200(12MB)	Active
3849	max3934th	HAMZA	R-393 4th, BLOCK 15A	03161016672 - 0	Internet	22/Jan/2024	0 - 1200(12MB)	Active
3854	max4263rd	FAHAD	R-426 3rd, BLOCK 15A	03162107960 - 0	Internet	12/Jan/2024	0 - 1000(9MB)	Active
3855	max4382nd	MAXNET USER	R-438 2nd, BLOCK 15A	03343195412 - 00000000000	Internet	15/Jan/2024	0 - 1000(12MB)	Active
3857	max1863rd	MOHSIN	R-186 3rd , BLOCK 15A	03153419236 - 0	Internet	15/Jan/2024	0 - 1100(9MB)	Active
3884	max352g	MAXNET USER	R-352 Ground, BLOCK 15A	03242729316 - 0	Internet	15/Jan/2024	0 - 1200(12MB)	Active
3888	max65g	MAXNET USER	R-65 Ground, BLOCK 15A	03172217604 - 03140000000	Internet	24/Oct/2024	0 - 1800(22MB)	Active
3901	maxls19	SALMAN	LS-19 , BLOCK 15A	03009292802 - 0	Internet	20/Jan/2024	0 - 1100(12MB)	Active
3909	max1352nd	AMIR	R-135 2nd, BLOCK 15A	03002100064 - 0	Internet	31/Jan/2024	0 - 1500(17MB)	Active
3928	max1761st	NADEEM	R-176 1st, BLOCK 15A	03007786439 - 0	Internet	04/Feb/2024	0 - 1500(17MB)	Active
4036	max111	OWAIS	R-111 Ground, BLOCK 15A	03160258054 - 00000000000	Internet	26/Mar/2024	0 - 1100(9MB)	Active
4358	max282g	TAHIR	R-282 Ground, BLOCK 15A	03338938886 - 0	Internet	09/Mar/2024	0 - 1000(9MB)	Active
4550	max372ndb	NOMAN	R-37 2nd Back, BLOCK 15A	03332436276 - 0	Internet	15/Mar/2024	0 - 1600(17MB)	Active
5010	max2212nd	REHAN	R-221 2nd, BLOCK 15A	03162139225 - 03172531001	Internet	14/May/2024	0 - 1800(22MB)	Active
5016	max1972nd	MAXNET USER	R-197 2nd, BLOCK 15A	03352204257 - 0	Internet	01/Jun/2024	0 - 1200(12MB)	Active
5052	max3443rd	ANAS	R-344 3rd, BLOCK 15A	03142047108 - 03142047108	Internet	07/Jun/2024	0 - 1000(9MB)	Active
5061	max71g	AHMED	R-71 Ground, BLOCK 15A	03352470606 - 0	Internet	20/Jun/2024	0 - 1500(17MB)	Active
5109	max2772nd	FURQAN	R-277 2nd, BLOCK 15A	03453200150 - 0	Internet	23/Apr/2024	0 - 1600(22MB)	Active
5120	max2651st	SHAHBAZ	R-265 1st Back, BLOCK 15A	03102622648 - 0	Internet	11/Jul/2024	0 - 1200(12MB)	Active
5162	max1991st	SHAHRUKH	R-199 1ST, BLOCK 15A	03319292834 - 0	Internet	19/Jul/2024	0 - 1400(17MB)	Active
5191	max385s	ZEESHAN	R-385 Zeeshan Estate, BLOCK 15A	03170218116 - 0	Internet	08/Aug/2024	0 - 1100(9MB)	Active
5253	max365s	DILSHAD	R-365 Shop, BLOCK 15A	03000733952 - 0	Internet	05/Aug/2024	0 - 1400(17MB)	Active
5273	max23s	YOUNIS HAIR SALOON	R-23 Shop, BLOCK 15A	03012554144 - 03082412115	Internet	11/Sep/2024	0 - 1600(17MB)	Active
5279	max126	MAXNET USER	R-126 Ground, BLOCK 15A	03452656325 - 0	Internet	01/Aug/2024	0 - 2000(34MB)	Active
5348	max400g	SYED NOOR	R-400 Ground, BLOCK 15A	03353061009 - 0	Internet	15/Sep/2024	0 - 1300(17MB)	Active
5372	max305	PARVAIZ	R-305 2nd, BLOCK 15A	03132225200 - 0	Internet	10/Oct/2024	0 - 1000(9MB)	Active
5431	max3083rd	SHEHROZE	R-308 3rd, BLOCK 15A	03333170649 - 0	Internet	20/Oct/2024	0 - 1200(12MB)	Active
5434	max410	MAXNET USER	R-410 2nd, BLOCK 15A	03312088781 - 0	Internet	10/Oct/2024	0 - 1300(17MB)	Active
5642	max4151st	RAZA ALI	R-415 1st Block 15, FB AREA DASTAGIR SOCIETY KARACHI, BLOCK 15A	03062186089 - 0	Internet	28/Dec/2024	0 - 6000(102MB)	Not Active
5644	max3001st	USMAN	R-300 1st, BLOCK 15A	03402367010 - 0	Internet	10/Dec/2024	0 - 2200(27MB)	Active
5698	max41	MUNIR	R-41 1st Front, BLOCK 15A	03332233436 - 0	Internet	17/Jan/2025	0 - 1600(17MB)	Active
5725	max3812nd	SALMAN	R-381 2nd , BLOCK 15A	03128867017 - 0	Internet	23/Jan/2025	0 - 1000(9MB)	Active
5729	max41-1stb	JIBRAN	R-41 1st Back, BLOCK 15A	03442540548 - 0	Internet	19/Jan/2025	0 - 1800(22MB)	Active
5757	max4153rd	HASSAN	R-415 3rd, BLOCK 15A	03412114426 - 0	Internet	26/Jan/2025	0 - 1300(12MB)	Active
5758	max308g	SYED HUSSAIN	R-308 Ground, BLOCK 15A	03333664007 - 03453829781	Internet	25/Jan/2025	0 - 1200(12MB)	Active
5760	max2822nd	MAXNET USER	R-282 2nd, BLOCK 15A	03142350440 - 0	Internet	25/Jan/2025	0 - 1200(12MB)	Active
6012	max74	SHOAIB	R-74 Ground, BLOCK 15A	03218929502 - 0	Internet	09/May/2025	0 - 1000(9MB)	Active
6174	max2712nd	WAHAJ	R-271 2nd, BLOCK 15A	03322307328 - 0	Internet	25/Jun/2025	0 - 2000(27MB)	Active
6267	max641st	SALMAN	R-64 1st, BLOCK 15A	03047074714 - 0	Internet	10/Jun/2025	0 - 1000(9MB)	Active
6374	max260g	ZAFAR	R-260 Ground, BLOCK 15A	03212287383 - 0	Internet	17/Jul/2025	0 - 1300(17MB)	Active
6488	max409	MAXNET USER	R-409 1st, BLOCK 15A	03333265320 - 0	Internet	15/Aug/2025	0 - 1200(12MB)	Active
6614	max4022nd	TALAL	R-402 2nd, BLOCK 15A	03120258965 - 0	Internet	11/Sep/2025	0 - 1800(22MB)	Active
6615	max414g	HAFEEZ	R-414 Ground, BLOCK 15A	03330206403 - 0	Internet	19/Sep/2025	0 - 1800(22MB)	Active
6790	maxls14g	ALI	LS-14 Ground, BLOCK 15A	03182994715 - 0	Internet	09/Oct/2025	0 - 1000(9MB)	Active
7014	max351g	WASEEM	R-351 Ground, BLOCK 15A	03009206115 - 0	Internet	15/Dec/2025	0 - 1200(12MB)	Active
7081	max4352nd	HAMZA	R-435 2nd, BLOCK 15A	03103581591 - 0	Internet	22/Jan/2026	0 - 2200(27MB)	Active
7082	max3732nd	MOIZ	R-373 2nd, BLOCK 15A	03173300076 - 0	Internet	22/Jan/2026	0 - 1200(12MB)	Active
7091	max3492nd	JAWAID	R-349 2nd, BLOCK 15A	03003923134 - 0	Internet	26/Jan/2026	0 - 1000(9MB)	Active
7159	max3173rd	FAISAL	R-317 3rd, BLOCK 15A	03328469314 - 0	Internet	18/Dec/2025	0 - 1200(12MB)	Active
7161	max348	AHMED	R-348, BLOCK 15A	03312291010 - 0	Internet	15/Feb/2026	0 - 1500(17MB)	Active
7163	max1423rd	MAXNET USER	R-142 3rd, BLOCK 15A	03101043302 - 0	Internet	17/Dec/2025	0 - 1200(12MB)	Active
7429	max13691st	ROHAIL	R-1369 1st, BLOCK 15A	03118335703 - 0	Internet	01/Jul/2026	0 - 1000(9MB)	Active
7533	max346	UMER	R-346 1st , BLOCK 15A	03343145063 - 0	Internet	08/Jun/2026	0 - 2000(22MB)	Active
7551	max134g	AYUB	R-134 BLOCK 15 G, BLOCK 15A	03112892613 - 0	Internet	16/Jul/2026	0 - 1200(17MB)	Active
7557	max2653rdf	MUZAMMIL	R-265 3RDF, BLOCK 15A	03323335314 - 0	Internet	15/Jul/2026	0 - 1500(17MB)	Active
7558	max266g	ADNAN	R-266 G, BLOCK 15A	03151138735 - 0	Internet	21/Jul/2026	0 - 2500(27MB)	Active
7559	max2662nd	REHAN	R-266 2ND, BLOCK 15A	03332248168 - 0	Internet	05/Jul/2026	0 - 1200(17MB)	Active
7562	max306	MAXNET USER	R-306 1st, BLOCK 15A	03332188243 - 0	Internet	16/Jul/2026	0 - 1200(17MB)	Active
7563	max3192nd	SHAHMEER	R-319 2ND, BLOCK 15A	03462858298 - 0	Internet	13/Jul/2026	0 - 1500(17MB)	Active
7581	max411g	MUDASSIR	R-411 BLOCK 15 G, BLOCK 15A	03221300567 - 0	Internet	20/Jul/2026	0 - 1200(17MB)	Active
7587	max109	ZOHIB	R-109, BLOCK 15A	03411005111 - 0	Internet	22/Jul/2026	0 - 1000(9MB)	Active
7692	max4211st	MAXNET USER	R-421 1ST, BLOCK 15A	00000000000 - 00000000000	Internet	10/Aug/2026	0 - 1200(17MB)	Active
7783	max374	NEDIANS INSTITUTE	R-374 Nedians Institute, BLOCK 15A	03331268117 - 0	Internet	10/Sep/2026	0 - 1500(17MB)	Active
7784	max250g	SAAD	R-250 Ground, BLOCK 15A	03122061600 - 0	Internet	22/Sep/2026	0 - 1200(12MB)	Active
7803	max434g	ADEEL	R-434 Ground, BLOCK 15A	03452424294 - 0	Internet	01/Aug/2026	0 - 1300(17MB)	Active
7815	max2133rd	MAQSOOD ALI	R-213 3RD FLOOR, BLOCK 15A	03322559546 - 0	Internet	02/Oct/2026	0 - 1500(17MB)	Active
8007	max512nd	SHAHMEER	R-51 2nd, BLOCK 15A	03092985509 - 0	Internet	24/Oct/2026	0 - 1200(12MB)	Active
8008	max3052nd	MUNEEB	R-305 2nd, BLOCK 15A	03333084406 - 0	Internet	15/Nov/2026	0 - 1500(17MB)	Active
8045	max1552nd	ATHER	R-155 2nd, BLOCK 15A	03453383466 - 0	Internet	25/Nov/2026	0 - 1500(17MB)	Active
`.trim();

const MONTH_MAP = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

function parseInstallDate(value) {
  const match = /^(\d{2})\/([A-Za-z]{3})\/(\d{4})$/.exec(value.trim());
  if (!match) throw new Error(`Invalid install date: ${value}`);
  const day = Number(match[1]);
  const month = MONTH_MAP[match[2]];
  const year = Number(match[3]);
  if (month == null) throw new Error(`Unknown month in date: ${value}`);
  return new Date(Date.UTC(year, month, day));
}

function parsePhones(value) {
  const [raw1 = "", raw2 = ""] = value.split("-").map((part) => part.trim());
  const isDummy = (phone) =>
    !phone || phone === "0" || /^0+$/.test(phone) || /^0+1$/.test(phone);
  const cell1 = raw1 || "00000000000";
  const cell2 = isDummy(raw2) ? undefined : raw2;
  return { cell1, cell2 };
}

function parseAddressSortAndBox(address) {
  const lsMatch = /\bLS-(\d+)\b/i.exec(address);
  if (lsMatch) {
    const lsNum = Number(lsMatch[1]);
    return {
      group: 1,
      houseNum: lsNum,
      floorOrder: getFloorOrder(address),
      boxNumber: "LS/15",
    };
  }

  const rMatch = /\bR-(\d+)(?:\/(\d+))?\b/i.exec(address);
  if (!rMatch) throw new Error(`Cannot parse house number from address: ${address}`);
  const houseNum = Number(rMatch[1]);
  return {
    group: 0,
    houseNum,
    floorOrder: getFloorOrder(address),
    boxNumber: findBoxNumberForHouse(houseNum),
  };
}

function getFloorOrder(address) {
  const text = address.toLowerCase();
  if (/\bshop\b/.test(text) || /\bbata\b/.test(text)) return 0;
  if (/\bground\b|\b15\s+g\b|\bg\s*,/.test(text)) return 1;
  if (/\b1st\b|\b!st\b/.test(text)) return 2;
  if (/\b2nd\b/.test(text)) return 3;
  if (/\b3rd\b/.test(text)) return 4;
  if (/\b4th\b/.test(text)) return 5;
  return 1;
}

const BOX_RANGES = [
  { min: 1, max: 11, boxNumber: "1-11" },
  { min: 12, max: 33, boxNumber: "12_33" },
  { min: 34, max: 44, boxNumber: "34_44" },
  { min: 45, max: 54, boxNumber: "45_54" },
  { min: 55, max: 74, boxNumber: "55_74" },
  { min: 75, max: 94, boxNumber: "75_94" },
  { min: 95, max: 114, boxNumber: "95_114" },
  { min: 115, max: 124, boxNumber: "115_124" },
  { min: 125, max: 134, boxNumber: "125_134" },
  { min: 135, max: 154, boxNumber: "135_154" },
  { min: 155, max: 174, boxNumber: "155_174" },
  { min: 175, max: 194, boxNumber: "175_194" },
  { min: 195, max: 204, boxNumber: "195_204" },
  { min: 205, max: 214, boxNumber: "205_214" },
  { min: 215, max: 234, boxNumber: "215_234" },
  { min: 235, max: 254, boxNumber: "235_254" },
  { min: 255, max: 274, boxNumber: "255_274" },
  { min: 275, max: 284, boxNumber: "275_284" },
  { min: 285, max: 294, boxNumber: "285_294+1361_1370" },
  { min: 1361, max: 1370, boxNumber: "285_294+1361_1370" },
  { min: 295, max: 314, boxNumber: "295_314" },
  { min: 315, max: 334, boxNumber: "315_334" },
  { min: 335, max: 354, boxNumber: "335_354" },
  { min: 355, max: 364, boxNumber: "355_364" },
  { min: 365, max: 374, boxNumber: "365_374" },
  { min: 375, max: 394, boxNumber: "375_394" },
  { min: 395, max: 414, boxNumber: "395_414" },
  { min: 415, max: 434, boxNumber: "415_434" },
  { min: 435, max: 444, boxNumber: "435_444" },
];

function findBoxNumberForHouse(houseNum) {
  const match = BOX_RANGES.find(
    (range) => houseNum >= range.min && houseNum <= range.max,
  );
  if (!match) {
    throw new Error(`No Block 15 box range matches house ${houseNum}`);
  }
  return match.boxNumber;
}

function parsePackageAndAmount(value) {
  const match = /^\d+\s*-\s*(\d+)\((\d+)MB\)$/i.exec(value.trim());
  if (!match) throw new Error(`Invalid package/amount format: ${value}`);
  return {
    internetAmount: Number(match[1]),
    speedMb: Number(match[2]),
  };
}

try {
  await connectDB();

  const [company, sublocality] = await Promise.all([
    Company.findOne({ companyName: "CyberNet" }).select("_id").lean(),
    SubLocality.findOne({ sublocalityName: "Block 15" }).select("_id").lean(),
  ]);

  if (!company) throw new Error("Company 'CyberNet' not found.");
  if (!sublocality) throw new Error("SubLocality 'Block 15' not found.");

  const missingPackages = [
    { packageName: "Thunder-9", salePrice: 1200, purchasePrice: 500 },
    { packageName: "Thunder-12", salePrice: 1400, purchasePrice: 500 },
  ];

  let createdPackages = 0;
  for (const pkg of missingPackages) {
    const existing = await Package.findOne({
      company: company._id,
      packageName: pkg.packageName,
    });
    if (!existing) {
      await Package.create({
        company: company._id,
        packageName: pkg.packageName,
        type: "INTERNET",
        salePrice: pkg.salePrice,
        purchasePrice: pkg.purchasePrice,
        isActive: true,
      });
      createdPackages += 1;
    }
  }

  const [packages, boxes] = await Promise.all([
    Package.find({ company: company._id, type: "INTERNET" }).lean(),
    Box.find({ sublocality: sublocality._id }).lean(),
  ]);

  const packageByName = new Map(
    packages.map((pkg) => [pkg.packageName.toLowerCase(), pkg._id]),
  );
  const boxByNumber = new Map(boxes.map((box) => [box.boxNumber, box._id]));

  const speedToPackageName = {
    9: "Thunder-9",
    12: "Thunder-12",
    17: "Thunder-17",
    22: "Thunder-22",
    27: "Thunder-27",
    34: "Thunder-32",
    52: "Thunder-52",
    102: "Thunder-102",
  };

  const parsedRows = RAW_TSV.split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cols = line.split("\t").map((part) => part.trim());
      if (cols.length < 9) {
        throw new Error(`Expected 9 columns, got ${cols.length}: ${line}`);
      }
      const [
        legacyId,
        internetId,
        name,
        address,
        contact,
        _type,
        installDate,
        cableInternet,
        rawStatus,
      ] = cols;

      const parsedAddr = parseAddressSortAndBox(address);
      const boxId = boxByNumber.get(parsedAddr.boxNumber);
      if (!boxId) {
        throw new Error(`Box '${parsedAddr.boxNumber}' not found in Block 15`);
      }

      const { internetAmount, speedMb } = parsePackageAndAmount(cableInternet);
      const packageName = speedToPackageName[speedMb];
      const internetPackageId = packageName
        ? packageByName.get(packageName.toLowerCase())
        : null;
      if (!internetPackageId) {
        throw new Error(`Package for ${speedMb}MB not found`);
      }

      const { cell1, cell2 } = parsePhones(contact);
      const status =
        rawStatus.toLowerCase() === "active" ? "ACTIVE" : "INACTIVE";

      return {
        legacyId: Number(legacyId),
        internetId,
        name,
        address,
        cell1,
        cell2,
        installationDate: parseInstallDate(installDate),
        connectionProvider: company._id,
        sublocality: sublocality._id,
        connectionType: "INTERNET",
        box: boxId,
        boxNumber: parsedAddr.boxNumber,
        internetPackage: internetPackageId,
        internetAmount,
        internetDiscount: 0,
        status,
        notes: `Legacy ID: ${legacyId}`,
        sortKey: parsedAddr,
      };
    });

  parsedRows.sort((a, b) => {
    if (a.sortKey.group !== b.sortKey.group) {
      return a.sortKey.group - b.sortKey.group;
    }
    if (a.sortKey.houseNum !== b.sortKey.houseNum) {
      return a.sortKey.houseNum - b.sortKey.houseNum;
    }
    if (a.sortKey.floorOrder !== b.sortKey.floorOrder) {
      return a.sortKey.floorOrder - b.sortKey.floorOrder;
    }
    return a.internetId.localeCompare(b.internetId);
  });

  let insertedCount = 0;
  let skippedCount = 0;
  let nextUserNumber = 1;
  const usedNumbers = new Set(
    (
      await Customer.find({ userNumber: { $type: "number" } })
        .select("userNumber")
        .lean()
    ).map((doc) => doc.userNumber),
  );

  for (const row of parsedRows) {
    const existing = await Customer.findOne({ internetId: row.internetId }).lean();
    if (existing) {
      skippedCount += 1;
      continue;
    }

    while (usedNumbers.has(nextUserNumber)) nextUserNumber += 1;
    const userNumber = nextUserNumber;
    usedNumbers.add(userNumber);
    nextUserNumber += 1;

    await Customer.create({
      userNumber,
      internetId: row.internetId,
      name: row.name,
      address: row.address,
      cell1: row.cell1,
      ...(row.cell2 ? { cell2: row.cell2 } : {}),
      installationDate: row.installationDate,
      connectionProvider: row.connectionProvider,
      sublocality: row.sublocality,
      connectionType: row.connectionType,
      box: row.box,
      internetPackage: row.internetPackage,
      internetAmount: row.internetAmount,
      internetDiscount: row.internetDiscount,
      status: row.status,
      notes: row.notes,
    });
    insertedCount += 1;
  }

  const preview = parsedRows.slice(0, 8).map((row, idx) => ({
    userNumber: idx + 1,
    internetId: row.internetId,
    address: row.address,
    box: row.boxNumber,
    fee: row.internetAmount,
  }));
  const tailPreview = parsedRows.slice(-5).map((row, idx) => ({
    userNumber: parsedRows.length - 5 + idx + 1,
    internetId: row.internetId,
    address: row.address,
    box: row.boxNumber,
    fee: row.internetAmount,
  }));

  console.log(
    JSON.stringify(
      {
        createdPackages,
        parsedTotal: parsedRows.length,
        insertedCount,
        skippedCount,
        firstRows: preview,
        lastRows: tailPreview,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error("Unable to seed customers:", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
