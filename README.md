# 相机缓冲设备
`views.json` 包括双帧小图及两种输出映射。同一储区内，视图地址以 `base + y * stride + x` 计，区间中的元素为有符号整数。源和输出尺寸可不同，但同时在储区界内。表达式稿的 `current(dx,dy)`、`previous(dx,dy)` 相对当前输出位置读图，越界根据 `edge` 模式处理，`calibration` 读当行项。 `clip` 在声明位置饱和；参数不按整数隐式转型。
`cameraPort(profile, storage)` 暴露设备读写接口。 `read` 与 `write` 消耗寻址额度，`reserve` 与 `release` 计暂存字节。设备账记录实际访问，`frame` 开始下一采集窗口。储区不能通过接口外读写。 `inspect` 仅供工控机对照和观测，不属于测量制品的读接口。
Node.js 22 或 24 下运行 `npm test` 检查接口和相交视图。
`chain.json` 给出跨采集的双输出与地址轮换。前一窗口的 `writeReserve` 用作新窗口的 `current`，另一输出用作 `previous`。在图像边界之外以不重复原端点的镜像映射完成。元素以有符号设备位宽写回，在暂存合同中每个像素占固定四字节。 `chain.cam` 的 `stage` 可显式读取已完成的前阶段输出，未显式声明的表达式仍读办理前的输入。 `check` 声明用于观察端的读数，不向相机储区写新视图。
