from dataclasses import dataclass
from itertools import chain
from types import MappingProxyType
from typing import Callable
from blocks import arithmetic as a, datapath as d, logic as l, control as k
from . import memory as m, routing as r, timing as t, logic as v
from .network import Circuit as C


@dataclass(frozen=True)
class Part:
    family: str
    bench: str
    build: Callable

    def __call__(self,c,*args,**kwargs):
        return self.build(c,*args,**kwargs)


def library():
    parts = {}
    def add(family,bench,*parts_by_name,**aliases):
        for name,fn in chain(((f.__name__,f) for f in parts_by_name),aliases.items()):
            if name in parts or not callable(fn):
                raise ValueError(name)
            parts[name] = Part(family,bench,fn)

    add('devices','pass_and_cmos',mosfet=C.mos,nmos=C.nmos,pmos=C.pmos,cmos=m.cmos_pair,
        nmos_pass=m.nmos_pass,pmos_pass=m.pmos_pass)
    add('devices','transmission_gate',m.transmission_gate)
    add('devices','active_loads',m.pull_up,m.pull_down)
    add('devices','gate_charge',m.storage_gate)
    add('devices','capacitive_coupling',capacitor=C.cap)
    add('devices','bootstrap',m.bootstrap)
    add('logic','combinational',inverter=C.inv,nand=C.nand,nor=C.nor,and_gate=C.and_,or_gate=C.or_,
        xor=C.xor,xnor=C.xnor,aoi=C.aoi,oai=C.oai)
    add('logic','tri_state',tri_state=C.tri)
    add('routing','mux_demux',mux2=C.mux,mux=a.multiplexer,demux=a.demultiplexer)
    add('routing','binary_decoders',row_decoder=a.decoder,column_decoder=a.decoder,
        register_decoder=a.decoder,opcode_decoder=a.decoder)
    add('routing','encoders',a.encoder,a.priority_encoder)
    add('routing','magnitude_zero',a.magnitude,zero_detector=a.zero)
    add('storage','sr_latch',sr_latch=C.sr)
    add('storage','data_storage',d_latch=C.latch,d_flip_flop=C.dff)
    add('storage','jk_t_shift',jk_flip_flop=l.jk,t_flip_flop=l.toggle,shift_register=l.shift_register)
    add('storage','sram_scratchpad_16x4',sram_6t=m.sram_cell)
    add('storage','dram_1t1c',dram_1t1c=m.dram_cell)
    add('storage','dynamic_register_3t',dram_3t=m.dynamic_cell,dynamic_register=m.dynamic_register)
    add('alu','half_full_adders',a.half_adder,a.full_adder)
    add('alu','ripple_generate_propagate',a.carry_terms)
    add('alu','accumulator_feedback',a.ripple_adder)
    add('alu','twos_complement_subtractor',a.twos_complement,a.subtractor)
    add('alu','bitwise_array',bitwise_array=a.bitwise)
    add('alu','barrel_shift_rotate',a.shifter,a.rotator,a.rotate_link)
    add('alu','bcd_adjust',a.bcd_adjust)
    add('alu','alu_flag_latches',add_subtract=a.arithmetic,flag_latches=a.flag_latches,
        carry_link_latch=C.latch,zero_latch=C.latch,sign_latch=C.latch,overflow_latch=C.latch,
        borrow_latch=C.latch)
    add('datapath','accumulator_feedback',d.accumulator,temporary_register=d.register)
    add('datapath','general_index_file',d.register_file)
    add('datapath','memory_data_io',d.memory_data_register,d.io_latches)
    add('datapath','address_pointer_bank_page',memory_address_register=d.register,
        bank_register=d.register,page_register=d.register,address_registers=d.address_registers)
    add('flow','program_flow',d.program_counter,d.incrementer,branch_skip=d.conditional_branch,
        next_pc=d.next_pc)
    add('flow','jump_target',jump_target=d.branch_target)
    add('flow','hardware_call_stack',d.call_stack,d.stack_pointer)
    add('control','instruction_decode',k.instruction_register,k.instruction_decoder)
    add('control','microprogram',k.microcode_rom,k.microprogram_counter,control_gating=k.control_gates)
    add('control','timing_sequencer',k.timing_sequencer)
    add('control','phase_splitter',k.phase_generator,k.clock_distribution)
    add('control','interrupt_controller',k.interrupt_controller,k.interrupt_enables)
    add('control','reset_synchronizer',k.reset_synchronizer)
    add('memory','mask_rom_8x8',mask_rom=m.instruction_rom)
    add('memory','prom_fuse_8x8',m.prom)
    add('memory','sram_scratchpad_16x4',m.scratchpad,m.word_lines,m.precharge,m.write_driver)
    add('memory','sense_amplifier',m.sense_amplifier)
    add('memory','dram_1t1c',m.dram_column,m.restoring_sense,m.half_precharge)
    add('memory','timer',k.timer)
    add('memory','prescaler',k.prescaler)
    add('memory','ripple_counter',t.ripple_counter)
    add('interconnect','ideal_interconnect',r.data_bus,r.address_bus,r.control_lines)
    add('interconnect','internal_interconnect',loaded_bus=d.shared_bus,
        loaded_control_lines=d.control_lines,resistor=C.resistor)
    add('interconnect','accumulator_feedback',alu_feedback=d.alu_path,alu_bypass=d.alu_bypass)
    add('id4','id4_execute',v.id4_execute,v.id4_pc,v.id4_alu)
    return MappingProxyType(parts)


kit = library()
