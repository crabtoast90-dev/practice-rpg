"""Our knight's own rig, in numpy: glTF skin, forward kinematics, skinning, and an orthographic/perspective mask renderer."""
import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def q2m(q):
  x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def m2q(R):
  from scipy.spatial.transform import Rotation;return Rotation.from_matrix(R).as_quat()
def rotvec(v):
  v=np.asarray(v,float);th=np.linalg.norm(v,axis=-1)[...,None,None];k=v/np.maximum(np.linalg.norm(v,axis=-1)[...,None],1e-12)
  K=np.zeros(v.shape[:-1]+(3,3));K[...,0,1]=-k[...,2];K[...,0,2]=k[...,1];K[...,1,0]=k[...,2];K[...,1,2]=-k[...,0];K[...,2,0]=-k[...,1];K[...,2,1]=k[...,0]
  return np.eye(3)+np.sin(th)*K+(1-np.cos(th))*(K@K)
class Rig:
  def __init__(s,path,clothfix=True):
    b=open(path,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);bin_=b[20+n+8:]
    s.j=j
    def acc(i):
      a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']];o=bv.get('byteOffset',0)+a.get('byteOffset',0)
      dt=np.dtype(CT[a['componentType']]);nc=NC[a['type']];st=bv.get('byteStride',dt.itemsize*nc)
      raw=np.frombuffer(bin_,np.uint8,(a['count']-1)*st+dt.itemsize*nc,o)
      d=np.lib.stride_tricks.as_strided(raw,(a['count'],dt.itemsize*nc),(st,1)).copy().view(dt).reshape(a['count'],nc)
      if a.get('normalized'): d=d.astype(float)/np.iinfo(dt).max
      return d if nc>1 else d[:,0]
    s.acc=acc;s.bin=bin_
    sk=j['skins'][0];s.nodes=sk['joints'];s.names=[j['nodes'][i]['name'].replace('mixamorig:','') for i in s.nodes]
    s.N=len(s.nodes);s.idx={n:i for i,n in enumerate(s.names)}
    par={c:p for p,nd in enumerate(j['nodes']) for c in nd.get('children',[])}
    s.parent=[s.nodes.index(par[n]) if par.get(n) in s.nodes else -1 for n in s.nodes]
    s.IBM=acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float)
    s.restR=np.array([q2m(j['nodes'][n].get('rotation',[0,0,0,1])) for n in s.nodes])
    s.restT=np.array([j['nodes'][n].get('translation',[0,0,0]) for n in s.nodes],float)
    s.restS=np.array([j['nodes'][n].get('scale',[1,1,1]) for n in s.nodes],float)
    # root parent chain transform (armature nodes above Hips)
    s.rootM=np.eye(4);p=par.get(s.nodes[0])
    chain=[]
    while p is not None: chain.append(p);p=par.get(p)
    for p in reversed(chain):
      nd=j['nodes'][p];M=np.eye(4);M[:3,:3]=q2m(nd.get('rotation',[0,0,0,1]))*np.array(nd.get('scale',[1,1,1]));M[:3,3]=nd.get('translation',[0,0,0]);s.rootM=s.rootM@M
    prim=j['meshes'][0]['primitives'][0];A=prim['attributes']
    s.V=acc(A['POSITION']).astype(float);s.F=acc(prim['indices']).reshape(-1,3).astype(np.int32)
    s.JI=acc(A['JOINTS_0']).astype(int);s.JW=acc(A['WEIGHTS_0']).astype(float);s.JW/=s.JW.sum(1,keepdims=True)
    s.UV=acc(A['TEXCOORD_0']).astype(float)
    # order for FK (parents before children)
    s.order=[];seen=set()
    while len(s.order)<s.N:
      for i in range(s.N):
        if i not in seen and (s.parent[i]<0 or s.parent[i] in seen): s.order.append(i);seen.add(i)
    if clothfix: s.clothfix()
  def set_start(s,start):
    """start pose: local quaternions by bone name, replacing the bind rotation (deltas are solved on top)"""
    for n,q in start.items():s.restR[s.idx[n]]=q2m(q)
  def add_gear(s,gear):
    """append world-space meshes (exported at the start pose), each rigid on one bone. Returns {name: vertex ids}."""
    G=s.rest();out={}
    for g in gear:
      b=s.idx[g['bone']];W=np.array(g['pos'],float).reshape(-1,3);B=np.linalg.inv(G[b]@s.IBM[b])
      if g.get('alpha') and g.get('uv'):  # drop faces the texture cuts out (alphaTest 0.5)
        from PIL import Image
        A=np.asarray(Image.open(g['alpha']).convert('RGBA'))[...,3];uv=np.array(g['uv']).reshape(-1,2);h,w=A.shape
        a=A[((1-uv[:,1])*(h-1)).astype(int).clip(0,h-1),(uv[:,0]*(w-1)).astype(int).clip(0,w-1)]>127
        f=np.array(g['idx']).reshape(-1,3);g=dict(g,idx=f[a[f].sum(1)>=2].ravel().tolist())
      v=W@B[:3,:3].T+B[:3,3];n0=len(s.V)
      s.V=np.vstack([s.V,v]);s.F=np.vstack([s.F,np.array(g['idx'],np.int32).reshape(-1,3)+n0])
      ji=np.zeros((len(v),4),int);ji[:,0]=b;jw=np.zeros((len(v),4));jw[:,0]=1
      s.JI=np.vstack([s.JI,ji]);s.JW=np.vstack([s.JW,jw]);s.UV=np.vstack([s.UV,np.zeros((len(v),2))])
      out.setdefault(g['name'],[]).extend(range(n0,n0+len(v)))
    return out
  def world(s,Rloc,hipsT=None):
    """Rloc: [...,N,3,3] local rotations. hipsT: [...,3] hips local translation. Returns world 4x4 [...,N,4,4]."""
    sh=Rloc.shape[:-3];G=np.zeros(sh+(s.N,4,4));
    for i in s.order:
      L=np.zeros(sh+(4,4));L[...,:3,:3]=Rloc[...,i,:,:]*s.restS[i];L[...,:3,3]=s.restT[i];L[...,3,3]=1
      if i==0 and hipsT is not None: L[...,:3,3]=hipsT
      G[...,i,:,:]=(s.rootM@L) if s.parent[i]<0 else G[...,s.parent[i],:,:]@L
    return G
  def rest(s):return s.world(s.restR.copy())
  def skin(s,G,vid=None):
    M=G@s.IBM  # [...,N,4,4]
    V=s.V if vid is None else s.V[vid];JI=s.JI if vid is None else s.JI[vid];JW=s.JW if vid is None else s.JW[vid]
    Mv=M[...,JI,:3,:]  # [...,n,4,3,4]
    p=np.einsum('...nkij,nj->...nki',Mv[...,:3],V)+Mv[...,3]
    return np.einsum('...nki,nk->...ni',p,JW)
  def clothfix(s,r0=0.06,r1=0.16,toHips=1.0):
    G=s.rest();bp={n:G[i,:3,3] for n,i in s.idx.items()}
    hips=s.idx['Hips'];legset={}
    for sd in ('Left','Right'):
      for n in ('UpLeg','Leg','Foot','ToeBase','Toe_End'): legset[s.idx[sd+n]]=sd
    segs={sd:[(bp[sd+a],bp[sd+b]) for a,b in (('UpLeg','Leg'),('Leg','Foot'),('Foot','ToeBase'))] for sd in ('Left','Right')}
    # bind-space vertex positions = rest skinned
    P=s.skin(G);changed=0
    for i in range(len(P)):
      w={}
      for k in range(4):
        if s.JW[i,k]>0: w[s.JI[i,k]]=w.get(s.JI[i,k],0)+s.JW[i,k]
      if not any(b in legset for b in w):continue
      d=1e9
      for sd in segs:
        for a,b in segs[sd]:
          ab=b-a;t=np.clip(np.dot(P[i]-a,ab)/np.dot(ab,ab),0,1);d=min(d,np.linalg.norm(a+t*ab-P[i]))
      keep=np.clip((r1-d)/(r1-r0),0,1)
      if keep>=1:continue
      changed+=1
      for b,x in list(w.items()):
        sd=legset.get(b)
        if not sd:continue
        mv=x*(1-keep);w[b]=x-mv;w[hips]=w.get(hips,0)+mv*toHips;up=s.idx[sd+'UpLeg'];w[up]=w.get(up,0)+mv*(1-toHips)
      top=sorted([(b,x) for b,x in w.items() if x>1e-4],key=lambda t:-t[1])[:4];sm=sum(x for _,x in top)
      for k in range(4):
        s.JI[i,k]=top[k][0] if k<len(top) else 0;s.JW[i,k]=top[k][1]/sm if k<len(top) else 0
    s.changed=changed

# ---- cameras: orthographic, defined by yaw (deg about +y), pixel scale and image centre of the world origin
def cam_axes(yaw):
  a=np.radians(yaw);c,s=np.cos(a),np.sin(a)
  # camera looks along -dir; dir = (sin yaw, 0, cos yaw). right = (cos yaw,0,-sin yaw); up = y
  return np.array([[c,0,-s],[0,1,0],[s,0,c]])
def project(P,cam):
  """P [...,3] world -> pixel [...,2] in panel coords (x right, y down)."""
  R=cam_axes(cam['yaw']);q=P@R.T
  return np.stack([cam['cx']+cam['s']*q[...,0],cam['cy']-cam['s']*q[...,1]],-1)

class Raster:
  def __init__(s,W,H):
    import moderngl;s.ctx=moderngl.create_standalone_context(backend='egl');s.W,s.H=W,H
    s.fbo=s.ctx.framebuffer(color_attachments=[s.ctx.texture((W,H),4,dtype='f4')],depth_attachment=s.ctx.depth_renderbuffer((W,H)))
    s.prog=s.ctx.program(vertex_shader='''#version 330
in vec3 p;in vec3 w;in vec3 n;out vec3 vw;out vec3 vn;uniform vec2 sz;
void main(){vw=w;vn=n;gl_Position=vec4(p.x/sz.x*2.-1.,1.-p.y/sz.y*2.,p.z,1.);}''',
    fragment_shader='''#version 330
in vec3 vw;in vec3 vn;out vec4 o;uniform int mode;
void main(){ if(mode==0){o=vec4(vw,1.);} else {vec3 n=normalize(vn);float l=0.35+0.65*max(dot(n,normalize(vec3(0.4,0.7,0.6))),0.);o=vec4(l,l,l,1.);} }''')
    s.prog['sz'].value=(W,H)
  def render(s,P,F,cam,mode=0):
    """P: [n,3] world vertices. Returns float image [H,W,4]: xyz world + alpha (mode 0) or shading."""
    uv=project(P,cam);R=cam_axes(cam['yaw']);depth=(P@R.T)[:,2]
    z=0.5-depth/20.  # nearer camera (larger depth along dir) -> smaller z
    nrm=np.zeros_like(P);tri=P[F];fn=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    for k in range(3):np.add.at(nrm,F[:,k],fn)
    nrm/=np.linalg.norm(nrm,axis=1,keepdims=True)+1e-12
    data=np.concatenate([uv,z[:,None],P,nrm],1).astype('f4')
    vbo=s.ctx.buffer(data.tobytes());ibo=s.ctx.buffer(F.astype('i4').tobytes())
    vao=s.ctx.vertex_array(s.prog,[(vbo,'3f 3f 3f','p','w','n')],ibo)
    s.prog['mode'].value=mode
    s.fbo.use();s.ctx.enable(s.ctx.DEPTH_TEST);s.ctx.clear(0,0,0,0)
    vao.render();img=np.frombuffer(s.fbo.color_attachments[0].read(),'f4').reshape(s.H,s.W,4)[::-1]
    vao.release();vbo.release();ibo.release();return img.copy()
