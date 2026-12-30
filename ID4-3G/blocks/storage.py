from fractions import Fraction

class FuseImage:
    def __init__(self,rows,width):
        if rows<1 or width<1:raise ValueError()
        self.width=width
        self._rows=[0]*rows
    def pulse(self,address,links):
        if not 0<=address<len(self._rows) or not 0<=links<1<<self.width:raise ValueError()
        self._rows[address]|=links
    def read(self,address):
        if not 0<=address<len(self._rows):raise ValueError()
        return self._rows[address]
    def image(self):
        return tuple(self._rows)

class IdealCapacitor:
    def __init__(self,capacitance,voltage=0):
        self.c=Fraction(capacitance)
        if self.c<=0:raise ValueError(capacitance)
        self.write(voltage)
    def write(self,voltage):
        self.q=self.c*Fraction(voltage)
    def read(self):
        return self.q/self.c
    def energy(self):
        return self.q*self.read()/2
    def share(self,other):
        if self is other:raise ValueError()
        delta=self.read()-other.read()
        voltage=(self.q+other.q)/(self.c+other.c)
        self.write(voltage)
        other.write(voltage)
        return self.c*other.c*delta**2/(2*(self.c+other.c))
    def bootstrap(self,coupler,clock_step):
        if self is coupler:raise ValueError()
        offset=coupler.read()-self.read()
        step=Fraction(clock_step)
        self.write(self.read()+step*coupler.c/(self.c+coupler.c))
        coupler.write(self.read()+offset-step)
        return self.read()

class IdealMemory:
    def __init__(self,rows,width,capacitance=30,rail=Fraction(1)):
        if rows<1 or width<1 or rail<=0:raise ValueError()
        self.rail=Fraction(rail)
        self.width=width
        self.rows=[[IdealCapacitor(capacitance) for _ in range(width)] for _ in range(rows)]
    def write(self,address,data):
        if not 0<=address<len(self.rows) or not 0<=data<1<<self.width:raise ValueError()
        for i,cell in enumerate(self.rows[address]):cell.write((data>>i&1)*self.rail)
    def read(self,address,bitline=40):
        if not 0<=address<len(self.rows):raise ValueError(address)
        word=0
        for i,cell in enumerate(self.rows[address]):
            line=IdealCapacitor(bitline,self.rail/2)
            cell.share(line)
            if line.read()==self.rail/2:raise ArithmeticError()
            bit=int(line.read()>self.rail/2)
            cell.write(bit*self.rail)
            word|=bit<<i
        return word
