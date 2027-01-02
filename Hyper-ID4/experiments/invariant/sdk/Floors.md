# Matrix powers and weighted delivery counts

[Implementation](../web/floors.js) · [Receiver theorem](Observer.md)

## Exponents valid for singular matrices

For a square matrix A of positive dimension w over the integers modulo 16 define

$$
M=2^{\lceil\log_2 w\rceil}\operatorname{lcm}_{1\le j\le w}(2^j-1),\qquad E=16M.
$$

Then $A^{4w+E}=A^{4w}$. To see this, first reduce modulo two. Each irreducible factor of degree j of the characteristic polynomial, apart from the variable z itself, divides $z^{2^j-1}-1$. Indeed its residue field has $2^j$ elements and the class of z is a unit. Raising the common odd power polynomial to the indicated power of two multiplies all those multiplicities by at least w in characteristic two. The factor $z^w$ covers the zero root. Cayley-Hamilton gives $A^w C=0$ modulo two, with $C=A^M-I$.

Over the integers, expand $A^{4w}((I+C)^{16}-I)$. Each term of degree k in C contains at least $\min(k,4)$ copies of the even matrix $A^w C$, since all factors commute. For k equal to 1, 2 and 3 the binomial coefficients are 16, 120 and 560. Every term vanishes modulo sixteen. This proves the stated identity, including the exact starting threshold.

For any $n\ge4w$ replace n by $4w+((n-4w)\bmod E)$. The code performs this reduction on large exponents, including the augmented matrices below. Since $E\ge4w$, $P=A^E$ is idempotent, commutes with A, and $A^{4w}(I-P)=0$. Every vector splits uniquely as $Px+(I-P)x$, with components in the image and kernel respectively. A acts invertibly on the image with inverse $A^{E-1}$ there. This also proves that the image equals the eventual image of A. The reported rank is the binary rank of P. The bound E can be extremely loose. The compiler never loops E times.

## Ordinary counts

For $n\ge0$, $m,a>0$ and signed b define

$$
f_i=\max(0,\lfloor(ai+b)/m\rfloor),\quad 0\le i<n.
$$

Drop the initial negative numerators, shifting b by a times the number dropped. In any complete run of $32m$ terms starting here, partition into 32 blocks of m terms. Block j adds $jma$ to the first block sum. The total vanishes modulo sixteen because both 32 and $32\cdot31/2$ do. The next term sequence differs from the initial one by $32a$. Thus scalar summation modulo sixteen may reduce n modulo $32m$.

Extract the whole parts of a and b by adding the corresponding triangular and constant sums. For $0\le a,b<m$, set $r=\lfloor(an+b)/m\rfloor$ and $s=an+b-rm$. The remaining sum counts pairs $(i,j)$ with $0\le i<n$ and $1\le j\le r$ and $jm\le ai+b$. If r is zero we are done. Otherwise a is positive. For fixed j there are $n-\lceil(jm-b)/a\rceil=\lfloor((r-j)m+s)/a\rfloor$ choices of i. This is the same sum with arguments $(r,a,m,s)$. The modulus decreases at every transpose.

For the Number specialization $m,a\le32768$, $b\le65536$ and $n<32m$ after initial reductions. The sum is bounded by $512am+32b\le 2^{39}+2^{21}$. All contributions are nonnegative. The transposes never increase n. Triangular products before halving are below $2^{40}$ and each reduced numerator is below $2^{36}$. Division followed by floor is exact here. A nonintegral quotient differs from an integer by at least the reciprocal of its denominator, and the numerator is well below $2^{52}$. The low four bits survive the final signed 32-bit conversion. All other cases use BigInt.

## Ordered weights

The general routine returns

$$
\sum_{i=0}^{n-1} A^{n-1-i} v f_i.
$$

Negative numerators precede a zero vector and can again be stripped. The scalar period reduction would change the matrix weights. Instead use two augmented linear maps on $(x,c,1)$,

$$
H:(x,c)\mapsto(Ax+cv,c),\qquad V:(x,c)\mapsto(x,c+1).
$$

Start with x zero and c equal to the quotient of b by m. Reduce b to its remainder. Write $q_i=\lfloor(ai+b)/m\rfloor$. For each i perform H and then $q_{i+1}-q_i$ copies of V. Induction gives c equal to the required count at each H and the final x equal to the weighted sum. The last updates to c are immaterial. Reducing all register operations modulo sixteen is exact.

Here juxtaposition means chronological order. In the matrix product the later operator multiplies on the left. For $a=dm+a'$ absorb $V^d$ immediately after each H and recurse with slope $a'$. For reduced slope the number of rises is $r=q_n$. Zero rises give $H^n$. Otherwise rise j follows horizontal step $s_j=\lceil(mj-b)/a\rceil$. Put $u=(m-b+a-1)\bmod a$. Then $s_{j+1}-s_j$ equals the difference of successive floor values of slope m, offset u and modulus a at indices j and j−1. This proves the ordered word identity

$$
W(n,m,a,b,H,V)=H^{s_1} W(r-1,a,m,u,V,H) V H^{n-s_r}.
$$

The inner word emits the first r−1 vertical steps with exactly the intervening horizontals. This recursion strictly decreases the modulus after slope reduction and handles coincident boundary events. It uses a logarithmic number of Euclidean stages and matrix powers by squaring. Bit costs depend on the integer sizes. No commutation between H and V is assumed.
