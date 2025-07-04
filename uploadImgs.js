// 本组件引用ctrip-image-uploader.js需要在_document.js中配置引用页面
'use strict';
import React, { useState, useEffect, useRef, forwardRef } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Mask, Swiper } from 'antd-mobile';
import { ImageUploader } from './image-uploader';
import { isInCtripApp, isIphone } from '@ctrip/nfes-util';
import Toast from '@ctrip/nfes/ui/ToastCDS';
import Loading from '@ctrip/nfes/ui/Loading';
import { CloseOutline } from 'antd-mobile-icons';
import VideoUpload from '../../components/videoUpload/VideoUpload';
import VideoPlayer from '@ctrip/nfes-ui/lib/components/IBUVideoPlayer';
import '@ctrip/nfes-ui/lib/components/IBUVideoPlayer/style.scss';
import './styles/uploadImgs.scss';

/**
 * @description: 支持上传图片和视频，上传视频时需要使用携程内域名防止跨域，例如改成：m.fws.qa.nt.ctripcorp.com
 * @param {*Object} data [可不传] 参数对象
 * @param {*String} keyName [可不传] 参数对象中图片列表的key，视频的key默认 video
 * @param {*Function} emitImgs [可不传] 列表变化时执行的回调，给传入data赋值 emitImgs(key, value, data)
 * @param {*Boolean} canEdit 是否可编辑
 * @param {*Boolean} preview 是否可查看
 * @param {*Number} maxImgCount 图片最大可上传数量，视频默认1个
 * @param {*Number} columns 图片列数
 * @param {*Number} imgList 默认图片列表
 * @param {*Boolean} canUploadVideo 是否支持上传视频
 * @param {*Boolean} singleMode 不回显模式，特殊场景使用
 * @param {*Object{playUrl: String, coverImageUrl: String}} video 默认视频
 * @param {*String} tips 提示语
 * @param {*Number} paddingTop 给个paddingTop，防止查看大图的时候 张数被手机刘海遮住
 * @param {*Function: (tasks) => Array} onUploadQueueChange 图片列表上传状态回调
 * @param {*Function: (images) => Array} onImageChange 图片上传回调
 * @param {*Function: (video) => Object} onVideoUpload 视频上传完成回调
 * @return {*}
 */
export default React.memo(forwardRef(({
    keyName,
    emitImgs,
    data,
    canEdit,
    maxImgCount = 5,
    columns = 4,
    imgList = [],
    canUploadVideo,
    video = {},
    tips,
    paddingTop,
    singleMode = false,
    preview = true,
    onUploadQueueChange,
    onImageChange,
    onVideoUpload,
}, ref) => {
    const [imgs, setImgs] = useState(Boolean(imgList) ? imgList : []);
    const [cPortal, setcPortal] = useState(false); // 在ImageUploader挂载后插入自定义视频上传按钮
    const [mask, setMask] = useState(false);
    const [swiperIndex, setSwiperIndex] = useState(0);
    const uploadImgsRef = useRef(null);
    const ImageUploaderRef = useRef(null);
    const videoRef = useRef(null);
    const videoImgRef = useRef(null);
    const [videoUrl, setVideoUrl] = useState(video?.playUrl);
    const [onloadVideo, setOnLoadVideo] = useState(false);
    const [percent, setPercent] = useState(0);
    const [warnTip, setWarnTip] = useState(false);
    let videoState = 5;

    useEffect(() => {
        emitImgs && emitImgs('UploadImgsRef', { current: uploadImgsRef, warnTips: warnTips }, data);
        canUploadVideo && videoUrl && insertVideoEl(videoUrl, video?.coverImageUrl);
    }, [data])

    const warnTips = () => {
        setWarnTip(true);
    }

    const Upload = async (file) => {
        let formData = new FormData();
        formData.append('file', file);
        if (window?.image?.CtripImageUploader) {
            const CtripUploader = new window.image.CtripImageUploader();
            return CtripUploader?.upload({
                channel: 'gs_food',
                scene: 'ydu9VYjr8SZAGVqHF218',
                file,
                userType: 'ctrip',
                cookieName: 'cticket',
                onNotify: progress => {
                    console.log(file?.name + ' progress: ' + progress.percent);
                },
            }).then(res => {
                return {
                    url: URL.createObjectURL(file),
                    id: res?.fpath,
                    onlineUrl: res?.url,
                }
            }).catch(err => {
                const error = new Error('errStatus: ' + err?.err?.status + ' ' + err?.err?.message);
                error.name = err?.code;
                throw error;
            });
        } else {
            throw `
                window.image.CtripImageUploader 不存在。
                本组件引用ctrip-image-uploader.js需要在_document.js中配置引用页面。
            `
        }
    };

    const onImgChange = (curImgs) => {
        setImgs(curImgs);
        const val = curImgs.map(x => {
            return {
                fileName: x?.id,
                url: x?.onlineUrl || x?.url
            }
        })
        onImageChange?.(val);
        warnTip && setWarnTip(false);
        keyName && emitImgs && emitImgs(keyName, val, data);
    }

    const beforeUpload = (file) => {
        if (file.size > 1024 * 1024 * 10) {
            Toast.show({
                content: '请选择小于 10M 的图片',
            });
            return null
        }
        return file
    }

    const _onUploadQueueChange = (tasks) => {
        onUploadQueueChange?.(tasks)
    }

    // 插入视频小图至图片列表第一位置
    const insertVideoEl = (videoUrl, videoCoverImg) => {
        const el = ImageUploaderRef.current.nativeElement.parentNode.parentNode;

        const container = document.createElement('div');
        container.classList.add('adm-image-uploader-cell');
        container.classList.add('flexCenter');

        const deleteIcon = React.createElement(CloseOutline, {
            className: `adm-image-uploader-cell-delete-icon`
        })
        const videoBox = <>
            <div className='adm-image adm-image-uploader-cell-image addedVideo' onClick={() => {
                setSwiperIndex(0)
                setMask(true)
            }}>
                <div className='myplayicon'>
                    <i className="iconfont">&#xf083a;</i>
                </div>
                {videoCoverImg ? <img loading="lazy" alt='' src={videoCoverImg} /> : <video ref={videoImgRef} autoPlay={isIphone ? true : false} mute="true">
                    <source src={videoUrl} />
                </video>}
            </div>
            {canEdit && <span className='adm-image-uploader-cell-delete' onClick={() => {
                // 从el里删除插入的container
                el.removeChild(container);
                setOnLoadVideo(false);
                setVideoUrl(undefined);
                emitImgs?.('video', undefined, data);
            }}>
                {deleteIcon}
            </span>}
        </>

        const root = createRoot(container);
        root.render(videoBox);

        el.insertBefore(container, el.firstChild);
    }

    const selectImageInCtrip = () => {
        var params = {
            buChanel: 'food',
            finishText: '完成',
            imagePreViewModel: 0,
            maxSelectableCount: singleMode ? 1 : Number(maxImgCount - imgs.length), //最多可选图片数量
            themeColorType: 0,
            lessTimeLimit: 5,
            sortType: 0,
            needBase64: false,
        };

        CtripPhoto?.selectImage(params, (res) => {
            const flagList = new Array(res?.images?.imagePathList?.length).fill(false);
            if (flagList.length) {
                Loading.show({
                    content: '即将呈现',
                    isShowCancel: false,
                    needMask: true,
                });
            }
            res?.images?.imagePathList?.forEach((x, i) => {
                const local_img_path = x;
                CtripImage?.imageToBase64({ filePath: local_img_path }, (res) => {
                    const base64Data = res?.base64;
                    const imgUrlBase64 = `data:image/png;base64,${base64Data}`;

                    const imgfile = blobToFile(dataURItoBlob(imgUrlBase64), '"image.png"');
                    ImageUploaderRef.current.onChange({
                        persist: () => { },
                        target: {
                            files: [imgfile]
                        }
                    })

                    flagList[i] = true;
                    const flag = flagList.every(x => x);
                    if (flag) {
                        Loading.hide();
                    }
                })
            })
        });
    }

    const blobToFile = (blob, fileName) => {
        return new File([blob], fileName, { type: blob.type });
    }

    const dataURItoBlob = (base64Data) => {
        const byteCharacters = atob(base64Data.split(',')[1]);
        const byteArrays = [];

        const sliceSize = 1024;  // 调整这个值以优化性能
        for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
            const slice = byteCharacters.slice(offset, offset + sliceSize);
            const byteNumbers = new Array(slice.length);
            for (let i = 0; i < slice.length; i++) {
                byteNumbers[i] = slice.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            byteArrays.push(byteArray);
        }

        const mimeString = base64Data.split(',')[0].split(':')[1].split(';')[0];
        return new Blob(byteArrays, { type: mimeString });
    }

    return <div className='UploadImgsBox' ref={uploadImgsRef}>
        <ImageUploader
            ref={ref => {
                ImageUploaderRef.current = ref;
                setcPortal(true);
            }}
            className='ImageUploader'
            value={imgs}
            onChange={onImgChange}
            upload={Upload}
            columns={columns}
            multiple={singleMode ? false : true}
            singleMode={singleMode}
            maxCount={maxImgCount}
            showUpload={canEdit && imgs.length < maxImgCount}
            onCountExceed={exceed => {
                Toast.show({
                    content: `最多选择${maxImgCount}张图片`,
                });
            }}
            beforeUpload={beforeUpload}
            deletable={canEdit}
            preview={false}
            onPreview={(index, item) => {
                if (preview) {
                    setSwiperIndex(videoUrl ? index + 1 : index)
                    setMask(true)
                }
            }}
            disableUpload={isInCtripApp ? true : false}
            onUploadQueueChange={_onUploadQueueChange}
        >
            <div className='addImageAction' style={warnTip ? { border: '1px solid red' } : {}} onClick={isInCtripApp ? selectImageInCtrip : void (0)}>
                <i className={'iconfont'}>&#xf05e3;</i>
                <p>上传图片</p>
            </div>
        </ImageUploader>

        {canEdit && <p className='tips'>{tips ? tips : '图片格式为jpg或png，单张大小不超过10M，推荐上传横图'}</p>}

        {/* 插入上传视频按钮至上传图片按钮后面 */}
        {canEdit && canUploadVideo && cPortal && !videoUrl && createPortal(
            <VideoUpload
                onComplete={(e) => {
                    const previewUrl = `${e?.previewUrl}?auth=${e?.auth}`;
                    const localVideoUrl = e?.fileUrl;
                    const coverImageUrl = e?.coverImageUrl;
                    setVideoUrl(previewUrl);
                    warnTip && setWarnTip(false);
                    emitImgs?.('video', {
                        videoId: e?.videoId
                    }, data);
                    onVideoUpload?.({
                        videoId: e?.videoId,
                        previewUrl: previewUrl,
                    })
                    insertVideoEl(previewUrl, false);
                    setTimeout(() => {
                        videoImgRef?.current?.pause();
                    }, 500)
                }}
                onPercent={(e) => {
                    !onloadVideo && setOnLoadVideo(true);
                    setPercent(e);
                }}
                onError={(e) => {
                    console.log(e);
                    setOnLoadVideo(false);
                }}
            >
                <div className='adm-image-uploader-upload-button-wrap'>
                    <div className='addImageAction' style={warnTip ? { border: '1px solid red' } : {}}>
                        <i className={'iconfont'}>&#xf480;</i>
                        {onloadVideo ? <p className='videoUploadState'>{`上传中(${percent > 1 ? percent - 1 : percent}%)`}</p> : <p className='videoUploadState'>上传视频</p>}
                    </div>
                </div>
            </VideoUpload>,
            ImageUploaderRef.current.nativeElement.parentNode.parentNode
        )}

        {/* 查看大图弹窗 */}
        {createPortal(
            <Mask visible={mask} destroyOnClose={true} opacity='thick'>
                <div className='overlayContent' onClick={() => setMask(false)}>
                    <Swiper
                        defaultIndex={swiperIndex}
                        indicator={(total, current) => <div className='indicatorBox' style={{ top: 12 + (paddingTop || 0) }}>
                            <span>{current + 1} / {total}</span>
                            <div className='closeIcons' onClick={() => setMask(false)}>
                                <i className={'iconfont'}>&#xe940;</i>
                            </div>
                        </div>}
                        onIndexChange={(index) => {
                            if (videoRef.current && videoState == 1) {
                                videoRef.current.pause();
                            }
                        }}
                    >
                        {videoUrl && <Swiper.Item key={new Date().getTime()} onClick={(e) => { e.stopPropagation(); e.preventDefault(); }}>
                            {mask && <VideoPlayer
                                ref={videoRef}
                                videoUrl={videoUrl}
                                // posterUrl={review?.imageUrl}
                                autoplay={false}
                                isCtrip={true}
                                mode={'embed'}
                                muted={false}
                                showSoundInEmbed={false}
                                noResourceTip="视频资源审核中，请稍后查看"
                                onVideoPlayerStateChange={s => {
                                    videoState = s
                                }} // -1播放错误, 0空闲, 1播放中, 2暂停, 3缓冲中, 4播放完成
                            ></VideoPlayer>}
                        </Swiper.Item>}
                        {imgs.map((x, i) => {
                            return Boolean(x?.url) ? <Swiper.Item key={i}>
                                <div className='swiperItem'>
                                    <img loading="lazy" alt='' src={x.url} />
                                </div>
                            </Swiper.Item> : null
                        })}
                    </Swiper>
                </div>
            </Mask>,
            document.body,
            swiperIndex
        )}
    </div>
}));
