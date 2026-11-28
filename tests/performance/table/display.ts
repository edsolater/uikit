/**
 * 为测试读取当前活动显示路径的精确模式，避免 WMI 整数刷新率掩盖实际分数。
 *
 * Bun 驱动 Windows 原生查询；不修改显示设置，也不在这里决定帧率是否合格。
 */
import { execFileSync } from 'node:child_process'

/** 保留原生分数，不先将接近 120 的频率四舍五入。 */
interface DisplayRational { numerator: number; denominator: number }
/** 显示路径与模式用同一适配器身份关联，不能只按数组位置认领模式。 */
interface DisplayAdapter { low: number; high: number }
/** 活动路径同时保留桌面刷新设置与物理目标信号。 */
export interface DisplayPath {
  flags: number
  supportsVirtualMode: boolean
  boostRefreshRate: boolean
  source: { adapter: DisplayAdapter; id: number; modeIndex: number; status: number }
  target: {
    adapter: DisplayAdapter
    id: number
    modeIndex: number
    outputTechnology: number
    rotation: number
    scaling: number
    refreshRate: DisplayRational
    scanLineOrdering: number
    available: boolean
    status: number
  }
  targetSignal: {
    modeIndex: number
    modeId: number
    adapterLuid: DisplayAdapter
    pixelRate: number
    hSyncFreq: DisplayRational
    vSyncFreq: DisplayRational
    activeSize: { width: number; height: number }
    totalSize: { width: number; height: number }
    rawAdditionalSignalInfo: number
    videoStandard: number
    vSyncFreqDivider: number
    scanLineOrdering: number
  } | null
}
/** 原生结果与布局大小一同归档，便于复查平台查询的数据来源。 */
export interface DisplayConfiguration {
  queryFlags: number
  pathCount: number
  modeCount: number
  layout: { source: number; target: number; path: number; signal: number; mode: number }
  paths: DisplayPath[]
}

/**
 * 只负责 Win32 结构和调用约定。目标模式须与路径的类型、LUID、id 完全一致。
 * 只查询一次；两次 API 调用间配置改变时，保留错误和缓冲计数，让本次环境准备失败。
 */
const nativeQuery = String.raw`
using System;
using System.Runtime.InteropServices;
public static class TableDisplayQuery {
  [StructLayout(LayoutKind.Sequential)] public struct Luid { public uint low; public int high; }
  [StructLayout(LayoutKind.Sequential)] public struct Rational { public uint numerator, denominator; }
  [StructLayout(LayoutKind.Sequential)] public struct Region { public uint width, height; }
  [StructLayout(LayoutKind.Sequential)] public struct Source { public Luid adapter; public uint id, modeIndex, status; }
  [StructLayout(LayoutKind.Sequential)] public struct Target {
    public Luid adapter; public uint id, modeIndex, outputTechnology, rotation, scaling;
    public Rational refreshRate; public uint scanLineOrdering;
    [MarshalAs(UnmanagedType.Bool)] public bool available; public uint status;
  }
  [StructLayout(LayoutKind.Sequential)] public struct Path { public Source source; public Target target; public uint flags; }
  [StructLayout(LayoutKind.Sequential)] public struct Signal {
    public ulong pixelRate; public Rational hSyncFreq, vSyncFreq;
    public Region activeSize, totalSize; public uint additionalSignalInfo, scanLineOrdering;
  }
  [StructLayout(LayoutKind.Explicit, Size=64)] public struct Mode {
    [FieldOffset(0)] public uint type; [FieldOffset(4)] public uint id; [FieldOffset(8)] public Luid adapter;
    [FieldOffset(16)] public Signal signal;
  }
  [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out uint paths, out uint modes);
  [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref uint paths, [Out] Path[] pathInfo, ref uint modes, [Out] Mode[] modeInfo, IntPtr topology);
  public static object Read() {
    if(Marshal.SizeOf(typeof(Source))!=20 || Marshal.SizeOf(typeof(Target))!=48 ||
       Marshal.SizeOf(typeof(Path))!=72 || Marshal.SizeOf(typeof(Signal))!=48 || Marshal.SizeOf(typeof(Mode))!=64)
      throw new Exception("显示查询结构布局与 Win32 不一致");
    const uint flags=2|16|64;
    uint pathCount,modeCount;
    int result=GetDisplayConfigBufferSizes(flags,out pathCount,out modeCount);
    if(result!=0)throw new Exception("GetDisplayConfigBufferSizes 错误码="+result+"，flags="+flags);
    uint allocatedPaths=pathCount,allocatedModes=modeCount;
    var paths=new Path[pathCount];var modes=new Mode[modeCount];
    result=QueryDisplayConfig(flags,ref pathCount,paths,ref modeCount,modes,IntPtr.Zero);
    if(result!=0)throw new Exception("QueryDisplayConfig 错误码="+result+"，flags="+flags+
      "，allocatedPaths="+allocatedPaths+"，allocatedModes="+allocatedModes+
      "，returnedPaths="+pathCount+"，returnedModes="+modeCount);
    var output=new object[pathCount];
    for(int index=0;index<pathCount;index++) {
      var path=paths[index];bool virtualMode=(path.flags&8)!=0;
      uint targetIndex=virtualMode?path.target.modeIndex>>16:path.target.modeIndex;
      object signal=null;
      if(targetIndex!=0xffffffff && targetIndex!=0xffff && targetIndex<modeCount) {
        var mode=modes[targetIndex];
        if(mode.type!=2 || mode.id!=path.target.id || mode.adapter.low!=path.target.adapter.low || mode.adapter.high!=path.target.adapter.high)
          throw new Exception("目标模式与显示路径的类型或身份不一致");
        signal=new {modeIndex=targetIndex,modeId=mode.id,adapterLuid=mode.adapter,mode.signal.pixelRate,
          mode.signal.hSyncFreq,mode.signal.vSyncFreq,mode.signal.activeSize,mode.signal.totalSize,
          rawAdditionalSignalInfo=mode.signal.additionalSignalInfo,
          videoStandard=mode.signal.additionalSignalInfo&65535,
          vSyncFreqDivider=(mode.signal.additionalSignalInfo>>16)&63,
          mode.signal.scanLineOrdering};
      }
      output[index]=new {path.flags,supportsVirtualMode=virtualMode,boostRefreshRate=(path.flags&16)!=0,
        source=path.source,target=path.target,targetSignal=signal};
    }
    return new {queryFlags=flags,pathCount,modeCount,
      layout=new {source=Marshal.SizeOf(typeof(Source)),target=Marshal.SizeOf(typeof(Target)),
        path=Marshal.SizeOf(typeof(Path)),signal=Marshal.SizeOf(typeof(Signal)),mode=Marshal.SizeOf(typeof(Mode))},paths=output};
  }
}`

/**
 * 计时开始前读取活动显示配置；非 Windows 或原生查询失败时明确抛错，不改用低精度值。
 */
export function readDisplayConfiguration(): DisplayConfiguration {
  if (process.platform !== 'win32') throw Error('精确显示查询需要 Windows QueryDisplayConfig')
  const script = "Add-Type -TypeDefinition @'\n" + nativeQuery + "\n'@\n[TableDisplayQuery]::Read() | ConvertTo-Json -Depth 12 -Compress"
  const output = execFileSync('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true })
  return JSON.parse(output) as DisplayConfiguration
}
