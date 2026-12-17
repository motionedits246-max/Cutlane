"""Original Cutlane hero. Render color-managed transparent poses with Blender."""
import bpy, math, os
from mathutils import Vector
from math import radians as R

bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=64
s.cycles.use_denoising=False
s.render.resolution_x=520
s.render.resolution_y=430
s.render.resolution_percentage=100
s.render.threads_mode='FIXED'
s.render.threads=8
s.render.film_transparent=True
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGBA'
s.view_settings.view_transform='AgX'
s.world=bpy.data.worlds.new('Studio')
s.world.use_nodes=True
s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.23,.25,.28,1)
s.world.node_tree.nodes.get('Background').inputs[1].default_value=.16

def mat(n,c,metal=0,rough=.4,light=0):
    m=bpy.data.materials.new(n);m.diffuse_color=(*c,1);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1)
    p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
    p.inputs['Emission Color'].default_value=(*c,1);p.inputs['Emission Strength'].default_value=light
    return m

body=mat('Black anodized alloy',(.028,.030,.033),.70,.31)
rim=mat('Black edge',(.063,.066,.070),.78,.26)
gasket=mat('Graphite rubber',(.009,.01,.011),.15,.53)
silver=mat('Brushed nickel',(.51,.53,.57),.77,.26)
inlay=mat('Chalk enamel',(.69,.72,.76),.32,.34)
fine=mat('Slate laser etch',(.24,.26,.29),.50,.40)
screen=mat('Smoked optical glass',(.009,.015,.022),.43,.25)
led=mat('Low white status',(.60,.69,.78),.08,.26,2.0)
warm=mat('White timecode',(.47,.57,.68),.28,.3,.65)

def slab(n,size,loc,m,b=.045,parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,0));o=bpy.context.object;o.name=n
    o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.parent=parent;o.location=loc;o.data.materials.append(m)
    be=o.modifiers.new('Machined edge','BEVEL');be.width=b;be.segments=4
    wn=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');wn.keep_sharp=True
    return o

def plate(n,coords,m,parent=None):
    mesh=bpy.data.meshes.new(n);mesh.from_pydata(coords,[],[tuple(range(len(coords)))]);mesh.update()
    o=bpy.data.objects.new(n,mesh);s.collection.objects.link(o);o.parent=parent;o.data.materials.append(m);return o

def engrave(text,x,z,size,m,y=-.31):
    c=bpy.data.curves.new(text,'FONT');c.body=text;c.size=size;c.extrude=.0006;c.space_character=1.17
    for fn in ['/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf','/usr/share/fonts/truetype/liberation2/LiberationMono-Bold.ttf']:
        if os.path.isfile(fn): c.font=bpy.data.fonts.load(fn);break
    o=bpy.data.objects.new(text,c);s.collection.objects.link(o);o.location=(x,y,z);o.rotation_euler.x=R(90);c.materials.append(m)

def bolt(x,z,m):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=.060,depth=.018,location=(x,-.331,z),rotation=(R(90),0,0))
    o=bpy.context.object;o.data.materials.append(m)
    slab('Recessed screw slot',(.050,.005,.009),(x,-.343,z),gasket,.002)

slab('Slate body',(3.43,.58,2.22),(0,0,-.16),body,.123)
slab('Front face',(3.29,.079,2.09),(0,-.29,-.15),body,.085)
slab('Anodized bright edge',(3.31,.028,.025),(0,-.33,.865),rim,.009)
slab('Ground-side detail',(3.05,.024,.017),(0,-.33,-1.124),rim,.007)
slab('Lower striped bar',(3.49,.57,.245),(0,0,1.005),rim,.049)
for i in range(6):
    x=-1.54+i*.555
    plate('Lower diagonal',[(x,-.289,.902),(x+.228,-.289,.902),(x+.417,-.289,1.111),(x+.185,-.289,1.111)],silver)
slab('Hinge plate',(.48,.09,.49),(-1.46,-.30,.83),gasket,.05)
bolt(-1.56,.91,silver);bolt(-1.35,.76,silver)
p=bpy.data.objects.new('Physical hinge',None);s.collection.objects.link(p);p.location=(-1.56,0,1.14)
slab('Movable arm',(3.48,.63,.245),(1.56,0,.115),body,.051,p)
slab('Silver stepped edge',(3.30,.023,.019),(1.56,-.321,.028),silver,.007,p)
for i in range(6):
    x=-.045+i*.551
    plate('Upper diagonal',[(x,-.317,.045),(x+.228,-.317,.045),(x+.409,-.317,.209),(x+.180,-.317,.209)],inlay,p)
slab('Optical readout',(2.52,.036,.40),(.015,-.331,.334),screen,.034)
engrave('CUTLANE',-1.23,.42,.163,inlay,-.352)
engrave('00:00:01:00',.24,.30,.132,warm,-.353)
slab('Power status',(.085,.012,.024),(-1.145,-.356,.262),led,.008)
engrave('STUDIO SLATE',-1.24,-.045,.11,fine,-.332)
for z in [-.195,-.59,-.94]:slab('Engraved rule',(2.51,.007,.012),(0,-.332,z),fine,.003)
slab('Columns',(.011,.008,.40),(-.495,-.332,-.393),fine,.002)
slab('Columns',(.011,.008,.40),(.335,-.332,-.393),fine,.002)
for txt,x in [('SCENE',-1.24),('TAKE',-.403),('ROLL',.44)]:engrave(txt,x,-.338,.09,fine,-.338)
for txt,x in [('01',-1.23),('04',-.40),('A001',.445)]:engrave(txt,x,-.508,.12,inlay,-.338)
engrave('EDIT / COLOR / AUDIO',-1.24,-.797,.106,fine,-.338)
bolt(1.43,-1.03,rim);bolt(-1.43,-1.03,rim)
for i in range(5):
    slab('Vent',(.09,.009,.018),(.82+i*.108,-.334,-.791),gasket,.004)

def track(o,t):o.rotation_euler=(Vector(t)-o.location).to_track_quat('-Z','Y').to_euler()

def light(n,energy,loc,aim,size,col,shape='DISK',size_y=None):
    d=bpy.data.lights.new(n,'AREA');d.energy=energy;d.color=col;d.shape=shape;d.size=size
    if size_y is not None:d.size_y=size_y
    o=bpy.data.objects.new(n,d);s.collection.objects.link(o);o.location=loc;track(o,aim)

light('Top cool softbox',480,(-2.5,-3,6),(0,0,.2),4.4,(.91,.95,1))
light('Right silver strip',510,(4.4,.8,3.7),(0,0,.2),3.7,(.90,.95,1),'RECTANGLE',1.0)
light('Neutral front fill',76,(-1,-5,1),(0,0,0),3,(1,1,1))
light('Steel rear rim',365,(.4,3.0,3.4),(0,0,.5),2.1,(.78,.86,1))
light('Low side reflection',23,(3,-3,-2),(0,0,-.3),2.5,(.94,.97,1))
cam=bpy.data.cameras.new('Camera');o=bpy.data.objects.new('Camera',cam);s.collection.objects.link(o);s.camera=o
o.location=(4.55,-9.5,4.9);track(o,(0,0,.78));cam.type='ORTHO';cam.ortho_scale=6.20

poses=[0,3,7,12,18,24,30,35,36,38,39]
for idx,deg in enumerate(poses):
    if os.getenv('POSES') and str(idx) not in os.environ['POSES'].split(','): continue
    p.rotation_euler.y=R(-deg)
    s.render.filepath=os.path.abspath(f'art/frame-{idx:02}.png')
    bpy.ops.render.render(write_still=True)
