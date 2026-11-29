# Codex Wallpaper Prism 验证

| 规则 | 由什么拦住 |
|---|---|
| 主界面背景适配必须同时覆盖独立 surface backing 和 main surface，并保留设置透明度 | `npm run test:browser` 的背景颜色与透明度检查 |
| 修改注入时，有运行中的 Codex 调试端口则验证真实主窗口，不能只用模拟页面宣称完成 | `node test/live-codex.mjs`，报告与截图保存于 artifacts |
| 清除聊天上下黑边，保留输入框本身的可读背景 | `npm run test:browser` 和 `node test/live-codex.mjs` 同时检查顶部背景图、底部 ::before 渐变及 ::after 实色底条 |
| 页头适配必须验证资料空间和插件页，覆盖共用吸顶页头的实色伪元素 | `node test/live-page-headers.mjs` 在真实应用切换两个页面，截图并检查页头各层背景 |
| 悬浮设置必须在真实应用中验证开关、拖动、缩放及配置写入 | `node test/live-floating.mjs`，Esc 需兼容 Codex 截获 keydown 的行为 |

不要向头像悬浮窗注入主窗口背景。窗口 URL 筛选后仍需检查实际 app-shell-frame。

本地插件安装还需运行 `npm run test:plugin`；安装后的实际 MCP 路径须用 `node test/installed-plugin.mjs` 验证，不能只检查清单存在。当前 Codex 兼容 MCP 配置使用相对参数和 `cwd: "."`，不依赖未展开的 `${PLUGIN_ROOT}`。Windows 安装器等待激活进程本身，不用 Start-Process -Wait 等待包含常驻服务的进程树。
| 会话消息和输入框使用磨砂玻璃，同时保留全局透明度 | `node test/live-glass.mjs` 检查真实消息、回复和输入框，截图验证可读性；`node test/live-codex.mjs` 验证全局透明度 |
| 音理主题素材必须真实解码，阅读列居中且最大 860px，装饰不能拦截输入，字体跟随应用设置 | `node test/live-neri.mjs` 检查资源、宽窄屏居中、字体原生值、低透明度边框、聚焦及截图 |
| 自定义侧栏图标原位替换 SVG，18px 统一尺寸与文字对齐，新聊天使用深色底 | `node test/live-sidebar.mjs` 检查真实图标、色值、对齐、项目折叠和点击命中 |
| 输入胶囊v1六片SVG角饰须固定48×48及-8px定位，顶部260×18/-9px、底部220×14/-7px，移除旧内层虚线缝边，随单/多行尺寸定位；替换旧PNG外圈，全部装饰不拦截输入，保留回底间距与茜红按钮 | node test/composer-border.mjs + node test/live-composer.mjs 检查资源解码、角饰定位、宽窄/展开、焦点、点击、底部间距和恢复 |
| 思考强度滑块须用宿主真实档位、松手才提交、键盘不与菜单冲突、切模型后更新档位并可恢复原生 | `node test/live-effort-slider.mjs` 在真实 Codex 验证拖动、方向键和 Home/End、五/六档模型、重开同步及恢复，结束还原模型与强度 |

| 额度双环须以内联SVG同步真实剩余额度，保留原生节点，0%无残点，多实例ID唯一且菜单可用 | `node test/live-quota.mjs` 修改并恢复显示属性，验证进度、聚焦、ID与原生菜单 |

| 波纹须比较实际图案，宽窄屏都需上下镜像一致，故意偏移必须被拒绝 | node test/live-frame.mjs + python test/frame-pixels.py |
| 完整主题不得依赖旧Prism或单独文字特效目录，迁移后旧数据保留 | 独立解压冷启动、内置视频与test/installed-plugin.mjs；文字特效开关持久化检查 |
| 禁用宿主插件必须停止后台服务并清除所有注入，不得由旧MCP重新拉起；升级保留禁用状态 | node --test test/lifecycle.test.mjs + 实机启用/禁用清理报告 |

| 设置列表不可因一张预览出错而全部失败；输入必须修改真实样式，状态不能无限停留应用中；入口位于左侧导航 | node test/live-settings.mjs + node test/live-floating.mjs |

| 自定义面板须保留目录/开关/轮换/下一张/恢复/快捷键与窄屏布局，原生蓝色checkbox不得露出 | node test/live-panel-ui.mjs（21项）+ node test/live-floating.mjs |

| 安装不能新增主题快捷方式；已有入口必须使用原生 Codex 用户目录，并追溯旧 Prism 创建记录清理重复入口 | powershell.exe -NoProfile -ExecutionPolicy Bypass -File test/shortcuts.ps1 |

| 额度归零、原生警示图标或关联 Tooltip 用尽提示须切换专用图标；恢复无跳位，所有 ID 与引用唯一且菜单保持原生 | node test/quota-exhausted.mjs + node test/live-quota.mjs + node test/live-quota-exhausted.mjs |

| 浅色模式须同步正文/侧栏/输入框/菜单及 Shadow DOM 设置，保留字体与壁纸；显式模式优先系统并可切回 | npm run test:appearance + node test/live-appearance.mjs（实机模式切换后恢复） |

| 边缘装饰必须在完整宿主的侧栏/顶栏上可见，不能只隐藏内容检查几何；深浅模式均不拦截输入 | node test/live-frame-visibility.mjs + test/frame-visibility.py；旧层级须被拒绝 |

| 透明度20%–98%和模糊0–40px须在主聊天背景/侧栏/两种气泡/输入框均生效，深浅模式都不可设隐藏下限；侧栏外壳不得重复叠加玻璃 | node test/live-glass-controls.mjs + python test/glass-pixels.py（真实键盘操作、低中高档、重开及还原、固定壁纸帧像素变化）；后台范围与面板一致 |

| 输入框底部原生控制区外壳必须透明，不能覆盖内部模型/语音/发送按钮 | node test/composer-border.mjs + node test/live-composer.mjs 检查长条背景、主按钮颜色和命中 |

| 星轨华框必须使用border-starlight四角及原始横/纵SVG平铺，角饰160–240px且比例统一；菜单文字须留空，头像区域不挖洞以免形成暗边 | node test/frame-starlight.mjs + node test/live-frame.mjs + python test/frame-pixels.py + node test/live-frame-visibility.mjs |
| 流式回复的正文更新不能触发输入框边框、菜单或额度图标的整页扫描 | `node test/long-chat.mjs` 用长对话和持续更新验证 |

| 头像框须保留原图及原生菜单点击，138% 静态叠加不裁切，禁用清除且 React 重建后恢复 | node test/avatar-frame.mjs + node test/live-avatar.mjs（实机菜单及截图） |

| ChatGPT 与 Codex 选中会话仅保留外层胶囊，内层按钮背景透明且不重复指示条 | node test/live-thread-selection.mjs（真实会话切换后恢复，深浅色及两类行结构） |

| 头像外不能用矩形、圆形或柔边遮罩切掉角饰光晕；背景须连续 | node test/live-avatar-background.mjs（实机像素与无遮罩基准相同，放回暗块必须被拒绝） |
